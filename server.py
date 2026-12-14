"""Serve Helix with player accounts, daily leaderboards and the ranked ladder.

Accounts are a name and password (PBKDF2-hashed) with bearer session tokens.
The server re-scores every submitted round, rolls its specimen drops with the
account's seed and recomputes ratings, so clients can't post a better shelf
or rating than their answers earned. Anonymous first-round totals still feed
the shared score curve.
"""
import argparse
import datetime
import hashlib
import hmac
import json
import math
import re
import secrets
import sqlite3
import threading
import time
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parent
START = datetime.date(2026, 12, 13)
ARCHIVE_FROM = -28
FILES = {
    "index.html": "text/html; charset=utf-8",
    "style.css": "text/css; charset=utf-8",
    "dm.woff2": "font/woff2",
    **{name: "text/javascript; charset=utf-8" for name in re.findall(
        r'<script src="([a-z-]+\.js)"></script>', (ROOT / "index.html").read_text())},
}
POINTS = (10, 25, 50, 75, 100, 150)
TOTALS = {0}
for _ in range(7):
    TOTALS = {n + points for n in TOTALS for points in (0, *POINTS)}
SPEC = json.loads(re.search(r"/\*specimens\*/(.*?)/\*end\*/", (ROOT / "specimens.js").read_text(), re.S)[1])
ITERATIONS = 200_000
SESSION_DAYS = 60
NAME = re.compile(r"[A-Za-z0-9_.-]{3,20}")
M = 0xFFFFFFFF


def today():
    return (datetime.datetime.now(datetime.timezone.utc).date() - START).days


# ---------- shared rules, kept in step with specimens.js and profile.js ----------
def imul(a, b):
    return (a * b) & M


def hash32(text):
    h = 2166136261
    for ch in text:
        h = imul((h ^ ord(ch)) & M, 16777619)
    return h


def seeded(seed):
    state = seed & M

    def nxt():
        nonlocal state
        state = (state + 0x6D2B79F5) & M
        t = imul(state ^ (state >> 15), 1 | state)
        t = ((t + imul(t ^ (t >> 7), 61 | t)) & M) ^ t
        return ((t ^ (t >> 14)) & M) / 4294967296
    return nxt


def roll(seed, day, index, tier):
    if tier < 0:
        return None
    r = seeded(hash32(f"{seed}|{day}|{index}|{tier}"))
    if r() >= SPEC["dropChance"][tier]:
        return None
    odds = SPEC["gradeOdds"][tier]
    u, grade = r() * 100, 0
    while grade < len(odds) - 1 and u >= odds[grade]:
        u -= odds[grade]
        grade += 1
    pool = [s for s in SPEC["specimens"] if s["grade"] == grade]
    spec = pool[math.floor(r() * len(pool))]
    return {"id": spec["id"], "grade": grade, "gilded": r() < SPEC["gilded"], "case": index}


def js_round(x):
    return math.floor(x + 0.5)


def par(rating):
    return max(60, min(760, 140 + (rating - 1000) * 0.32))


def rating_of(scores):
    rating, games = 1000, 0
    for score in scores:
        delta = max(-30, min(45, js_round((score - par(rating)) * 0.14)))
        if games < 5:
            delta *= 2
        rating = max(0, rating + delta)
        games += 1
    return rating, games


def score_of(tiers):
    return sum(POINTS[t] for t in tiers if t >= 0)


# ---------- storage ----------
def hash_password(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode(), salt, ITERATIONS)


def token_key(token):
    return hashlib.sha256(token.encode()).hexdigest()


class Store:
    def __init__(self, path):
        self.path = path
        with self.db() as db:
            db.executescript("""
            CREATE TABLE IF NOT EXISTS scores (day INTEGER, token TEXT, total INTEGER, PRIMARY KEY(day, token));
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE, handle TEXT, salt BLOB, hash BLOB,
                seed TEXT, created INTEGER, legacy_points INTEGER DEFAULT 0, legacy_robots INTEGER DEFAULT 0);
            CREATE TABLE IF NOT EXISTS sessions (key TEXT PRIMARY KEY, user INTEGER, expires INTEGER);
            CREATE TABLE IF NOT EXISTS results (
                user INTEGER, day INTEGER, mode TEXT, tiers TEXT, labels TEXT, score INTEGER, drops TEXT, at INTEGER,
                PRIMARY KEY(user, day));
            CREATE INDEX IF NOT EXISTS ranked_day ON results(day, mode, score);
            """)

    def db(self):
        return sqlite3.connect(self.path, timeout=5)

    # Anonymous score curve, as before accounts.
    def scores(self, day, submission=None):
        if day not in (today(), today() - 1):
            raise ValueError("List expired")
        with self.db() as db:
            if submission is not None:
                token, total = submission
                if not isinstance(token, str) or not re.fullmatch(r"[a-f0-9]{32}", token):
                    raise ValueError("Invalid round")
                if type(total) is not int or total not in TOTALS:
                    raise ValueError("Invalid score")
                db.execute("INSERT OR IGNORE INTO scores VALUES (?, ?, ?)", (day, token, total))
            return dict(db.execute("SELECT total, COUNT(*) FROM scores WHERE day=? GROUP BY total", (day,)))

    def register(self, name, password, handle, seed):
        salt = secrets.token_bytes(16)
        seed = seed if isinstance(seed, str) and re.fullmatch(r"[a-f0-9]{8,32}", seed) else secrets.token_hex(8)
        try:
            with self.db() as db:
                cur = db.execute("INSERT INTO users (name, handle, salt, hash, seed, created) VALUES (?, ?, ?, ?, ?, ?)",
                                 (name, handle or name, salt, hash_password(password, salt), seed, int(time.time())))
                return cur.lastrowid
        except sqlite3.IntegrityError:
            raise Conflict("That name is taken")

    def login(self, name, password):
        with self.db() as db:
            row = db.execute("SELECT id, salt, hash FROM users WHERE name=?", (name,)).fetchone()
        if row is None:
            hash_password(password, b"0" * 16)  # Same work whether or not the name exists.
            return None
        return row[0] if hmac.compare_digest(hash_password(password, row[1]), row[2]) else None

    def session(self, user):
        token = secrets.token_urlsafe(32)
        with self.db() as db:
            db.execute("DELETE FROM sessions WHERE expires < ?", (int(time.time()),))
            db.execute("INSERT INTO sessions VALUES (?, ?, ?)", (token_key(token), user, int(time.time()) + SESSION_DAYS * 86400))
        return token

    def user_for(self, token):
        if not token:
            return None
        with self.db() as db:
            row = db.execute("SELECT user FROM sessions WHERE key=? AND expires>=?", (token_key(token), int(time.time()))).fetchone()
        return row[0] if row else None

    def logout(self, token):
        with self.db() as db:
            db.execute("DELETE FROM sessions WHERE key=?", (token_key(token),))

    def set_handle(self, user, handle):
        with self.db() as db:
            db.execute("UPDATE users SET handle=? WHERE id=?", (handle, user))

    def profile(self, user):
        with self.db() as db:
            name, handle, seed, points, robots = db.execute(
                "SELECT name, handle, seed, legacy_points, legacy_robots FROM users WHERE id=?", (user,)).fetchone()
            rows = db.execute("SELECT day, mode, tiers, labels, score, drops, at FROM results WHERE user=?", (user,)).fetchall()
        results = {day: {"day": day, "mode": mode, "tiers": json.loads(t), "labels": json.loads(l), "score": score,
                         "drops": json.loads(d), "at": at} for day, mode, t, l, score, d, at in rows}
        return {"name": name, "handle": handle, "seed": seed, "owner": "server:" + name.lower(),
                "legacy": {"points": points, "robots": robots}, "results": results}

    def submit(self, user, rounds, legacy=None):
        now = today()
        with self.db() as db:
            seed = db.execute("SELECT seed FROM users WHERE id=?", (user,)).fetchone()[0]
            for r in rounds:
                day, tiers, mode = r["day"], r["tiers"], r["mode"]
                if mode == "ranked" and day < now - 1:
                    mode = "archive"  # Too late to count as that day's live list.
                drops = [d for d in (roll(seed, day, i, t) for i, t in enumerate(tiers)) if d]
                db.execute("INSERT OR IGNORE INTO results VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                           (user, day, mode, json.dumps(tiers), json.dumps(r["labels"]), score_of(tiers),
                            json.dumps(drops), r["at"]))
            if legacy:
                db.execute("UPDATE users SET legacy_points=MAX(legacy_points, ?), legacy_robots=MAX(legacy_robots, ?) WHERE id=?",
                           (legacy[0], legacy[1], user))

    def board(self, day, user=None, limit=50):
        with self.db() as db:
            rows = db.execute("""SELECT results.user, users.handle, results.score, results.tiers FROM results
                JOIN users ON users.id = results.user WHERE day=? AND mode='ranked' ORDER BY score DESC, at ASC""", (day,)).fetchall()
        entries, you, rank, last = [], None, 0, None
        for i, (uid, handle, score, tiers) in enumerate(rows):
            if score != last:
                rank, last = i + 1, score
            entry = {"rank": rank, "handle": handle, "score": score, "tiers": json.loads(tiers), "you": uid == user}
            if uid == user:
                you = entry
            if i < limit:
                entries.append(entry)
        return {"day": day, "count": len(rows), "entries": entries, "you": you}

    def ladder(self, user=None, limit=50):
        with self.db() as db:
            rows = db.execute("""SELECT results.user, users.handle, results.score FROM results JOIN users ON users.id = results.user
                WHERE mode='ranked' ORDER BY results.user, day""").fetchall()
        players = {}
        for uid, handle, score in rows:
            players.setdefault(uid, [handle, []])[1].append(score)
        table = sorted(((rating_of(s), handle, uid) for uid, (handle, s) in players.items()), key=lambda x: (-x[0][0], -x[0][1]))
        entries, you = [], None
        for i, ((rating, games), handle, uid) in enumerate(table):
            entry = {"rank": i + 1, "handle": handle, "rating": rating, "games": games, "you": uid == user}
            if uid == user:
                you = entry
            if i < limit:
                entries.append(entry)
        return {"count": len(table), "entries": entries, "you": you}


class Conflict(Exception):
    pass


class Limiter:
    """Allow a number of events per key in a sliding window."""

    def __init__(self, count, seconds):
        self.count, self.seconds, self.events, self.lock = count, seconds, {}, threading.Lock()

    def hit(self, key):
        now = time.monotonic()
        with self.lock:
            recent = [t for t in self.events.get(key, []) if now - t < self.seconds]
            recent.append(now)
            self.events[key] = recent
            return len(recent) <= self.count


# ---------- validation ----------
def clean_name(value):
    if not isinstance(value, str) or not NAME.fullmatch(value):
        raise ValueError("Use 3 to 20 letters, numbers, dots, dashes or underscores for your sign-in name")
    return value


def clean_password(value):
    if not isinstance(value, str) or not 8 <= len(value) <= 200:
        raise ValueError("Use a password of at least 8 characters")
    return value


def clean_handle(value, fallback=None):
    if value is None:
        return fallback
    text = re.sub(r"\s+", " ", re.sub(r"[^\w .'’-]", "", str(value))).strip()[:24]
    if len(text) < 2:
        raise ValueError("Choose a display name of 2 to 24 characters")
    return text


def clean_round(raw):
    if not isinstance(raw, dict):
        raise ValueError("Invalid round")
    day, tiers = raw.get("day"), raw.get("tiers")
    if type(day) is not int or not ARCHIVE_FROM <= day <= today():
        raise ValueError("That list isn't open")
    if not isinstance(tiers, list) or len(tiers) != 7 or any(type(t) is not int or not -2 <= t <= 5 for t in tiers):
        raise ValueError("Invalid round")
    labels = raw.get("labels") or []
    labels = [str(l)[:80] for l in labels[:7]] if isinstance(labels, list) else []
    at = raw.get("at")
    at = at if type(at) is int and 0 <= at < 2 ** 53 else int(time.time() * 1000)
    return {"day": day, "tiers": tiers, "labels": labels, "mode": "ranked" if raw.get("mode") == "ranked" else "archive", "at": at}


# ---------- HTTP ----------
class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass  # No access log of player addresses.

    def reply(self, data, mime="application/json", status=HTTPStatus.OK):
        if not isinstance(data, bytes):
            data = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def error(self, message, status=HTTPStatus.BAD_REQUEST):
        self.reply({"error": message}, status=status)

    @property
    def store(self):
        return self.server.store

    def token(self):
        auth = self.headers.get("Authorization", "")
        return auth[7:] if auth.startswith("Bearer ") else None

    def body(self, limit=65536):
        size = int(self.headers.get("Content-Length", "0") or 0)
        if not 0 < size <= limit or self.headers.get_content_type() != "application/json":
            raise ValueError("Invalid request")
        data = json.loads(self.rfile.read(size))
        if not isinstance(data, dict):
            raise ValueError("Invalid request")
        return data

    def do_GET(self):
        url = urlsplit(self.path)
        name = url.path[1:] or "index.html"
        if name.startswith("api/"):
            return self.api("GET", name[4:], parse_qs(url.query))
        if name not in FILES:
            return self.send_error(404)
        data = (ROOT / name).read_bytes()
        if name == "index.html":
            data = data.replace(b"<head>", b'<head><meta name="helix-scores" content="/api/scores"><meta name="helix-api" content="/api">')
        self.reply(data, FILES[name])

    def do_POST(self):
        url = urlsplit(self.path)
        if not url.path.startswith("/api/"):
            return self.send_error(404)
        self.api("POST", url.path[5:], parse_qs(url.query))

    def api(self, method, route, query):
        try:
            user = self.store.user_for(self.token())
            handler = ROUTES.get((method, route))
            if handler is None:
                return self.error("Not found", HTTPStatus.NOT_FOUND)
            return handler(self, user, query)
        except Unauthorized:
            return self.error("Sign in again", HTTPStatus.UNAUTHORIZED)
        except Conflict as e:
            return self.error(str(e), HTTPStatus.CONFLICT)
        except TooMany:
            return self.error("Too many attempts. Wait a few minutes and try again.", HTTPStatus.TOO_MANY_REQUESTS)
        except (ValueError, TypeError, KeyError) as e:
            message = str(e) if isinstance(e, ValueError) and str(e) and not str(e).startswith(("Expecting", "invalid literal")) else "Invalid request"
            return self.error(message)
        except sqlite3.Error:
            return self.error("Unavailable", HTTPStatus.SERVICE_UNAVAILABLE)

    # Anonymous first-round totals for the score curve.
    def scores(self, user, query, post=False):
        day = int(query.get("day", [""])[0])
        entry = None
        if post:
            body = self.body(256)
            if set(body) != {"token", "total"}:
                raise ValueError("Invalid round")
            entry = (body["token"], body["total"])
        try:
            self.reply(self.store.scores(day, entry))
        except ValueError:
            self.error("Invalid round")

    def register(self, user, query):
        if not self.server.signups.hit(self.client_address[0]):
            raise TooMany
        body = self.body()
        name, password = clean_name(body.get("name")), clean_password(body.get("password"))
        uid = self.store.register(name, password, clean_handle(body.get("handle"), name), body.get("seed"))
        self.reply({"token": self.store.session(uid), "profile": self.store.profile(uid)}, status=HTTPStatus.CREATED)

    def login(self, user, query):
        body = self.body()
        name = str(body.get("name", ""))[:40]
        password = str(body.get("password", ""))[:200]
        if not self.server.logins.hit(self.client_address[0]) or not self.server.logins.hit("name:" + name.lower()):
            raise TooMany
        uid = self.store.login(name, password)
        if uid is None:
            return self.error("That name and password don’t match", HTTPStatus.UNAUTHORIZED)
        self.reply({"token": self.store.session(uid), "profile": self.store.profile(uid)})

    def logout(self, user, query):
        if self.token():
            self.store.logout(self.token())
        self.reply({"ok": True})

    def me(self, user, query):
        if user is None:
            raise Unauthorized
        self.reply({"profile": self.store.profile(user)})

    def update_me(self, user, query):
        if user is None:
            raise Unauthorized
        self.store.set_handle(user, clean_handle(self.body().get("handle")))
        self.reply({"profile": self.store.profile(user)})

    def results(self, user, query):
        if user is None:
            raise Unauthorized
        body = self.body()
        rounds = body.get("results")
        if not isinstance(rounds, list) or len(rounds) > 500:
            raise ValueError("Invalid request")
        legacy = body.get("legacy")
        if legacy is not None:
            if not isinstance(legacy, dict) or any(type(legacy.get(k, 0)) is not int or not 0 <= legacy.get(k, 0) <= 10 ** 7 for k in ("points", "robots")):
                raise ValueError("Invalid request")
            legacy = (legacy.get("points", 0), legacy.get("robots", 0))
        self.store.submit(user, [clean_round(r) for r in rounds], legacy)
        self.reply({"profile": self.store.profile(user)})

    def board(self, user, query):
        day = int(query.get("day", [str(today())])[0])
        self.reply(self.store.board(day, user))

    def ladder(self, user, query):
        self.reply(self.store.ladder(user))


class Unauthorized(Exception):
    pass


class TooMany(Exception):
    pass


ROUTES = {
    ("GET", "scores"): Handler.scores,
    ("POST", "scores"): lambda h, u, q: Handler.scores(h, u, q, post=True),
    ("POST", "register"): Handler.register,
    ("POST", "login"): Handler.login,
    ("POST", "logout"): Handler.logout,
    ("GET", "me"): Handler.me,
    ("POST", "me"): Handler.update_me,
    ("POST", "results"): Handler.results,
    ("GET", "board"): Handler.board,
    ("GET", "ladder"): Handler.ladder,
}


def make_server(address, database):
    server = ThreadingHTTPServer(address, Handler)
    server.store = Store(database)
    server.logins = Limiter(20, 900)
    server.signups = Limiter(10, 3600)
    return server


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=3000)
    parser.add_argument("--db", type=Path, default=Path.home() / ".helix" / "scores.sqlite3")
    args = parser.parse_args()
    args.db.parent.mkdir(parents=True, exist_ok=True)
    with make_server((args.host, args.port), args.db) as app:
        print(f"Helix on http://{args.host}:{app.server_port}", flush=True)
        app.serve_forever()
