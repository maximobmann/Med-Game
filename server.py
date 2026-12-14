"""Serve Helix and collect anonymous first-round totals for each UTC day."""
import argparse
import datetime
import json
import re
import sqlite3
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
START = datetime.date(2026, 12, 13)
FILES = {
    "index.html": "text/html; charset=utf-8",
    "style.css": "text/css; charset=utf-8",
    "dm.woff2": "font/woff2",
    **{name: "text/javascript; charset=utf-8" for name in re.findall(
        r'<script src="([a-z-]+\.js)"></script>', (ROOT / "index.html").read_text())},
}
TOTALS = {0}
for _ in range(7):
    TOTALS = {n + points for n in TOTALS for points in (0, 10, 25, 50, 75, 100, 150)}


def today():
    return (datetime.datetime.now(datetime.timezone.utc).date() - START).days


def scores(path, day, submission=None):
    if day not in (today(), today() - 1):
        raise ValueError("List expired")
    with sqlite3.connect(path, timeout=5) as db:
        if submission is not None:
            token, total = submission
            if not isinstance(token, str) or not re.fullmatch(r"[a-f0-9]{32}", token):
                raise ValueError("Invalid round")
            if type(total) is not int or total not in TOTALS:
                raise ValueError("Invalid score")
            db.execute("INSERT OR IGNORE INTO scores VALUES (?, ?, ?)", (day, token, total))
        return dict(db.execute("SELECT total, COUNT(*) FROM scores WHERE day=? GROUP BY total", (day,)))


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass  # No access log of player addresses.

    def reply(self, data, mime="application/json", status=HTTPStatus.OK):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        name = urlsplit(self.path).path[1:] or "index.html"
        if name == "api/scores":
            return self.aggregate()
        if name not in FILES:
            return self.send_error(404)
        data = (ROOT / name).read_bytes()
        if name == "index.html":
            data = data.replace(b"<head>", b'<head><meta name="helix-scores" content="/api/scores">')
        self.reply(data, FILES[name])

    def do_POST(self):
        if urlsplit(self.path).path != "/api/scores":
            return self.send_error(404)
        self.aggregate(post=True)

    def aggregate(self, post=False):
        try:
            day = int(re.fullmatch(r"day=(-?\d{1,8})", urlsplit(self.path).query)[1])
            entry = None
            if post:
                size = int(self.headers.get("Content-Length", "0"))
                if not 0 < size <= 256 or self.headers.get_content_type() != "application/json":
                    raise ValueError
                body = json.loads(self.rfile.read(size))
                if not isinstance(body, dict) or set(body) != {"token", "total"}:
                    raise ValueError
                entry = (body["token"], body["total"])
            result = scores(self.server.database, day, entry)
        except (ValueError, TypeError):
            return self.reply(b'{"error":"Invalid round"}', status=400)
        except sqlite3.Error:
            return self.reply(b'{"error":"Unavailable"}', status=503)
        self.reply(json.dumps(result).encode())


def make_server(address, database):
    with sqlite3.connect(database) as db:
        db.execute("""CREATE TABLE IF NOT EXISTS scores (
            day INTEGER, token TEXT, total INTEGER, PRIMARY KEY(day, token)
        )""")
    server = ThreadingHTTPServer(address, Handler)
    server.database = database
    return server


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=3000)
    parser.add_argument("--db", type=Path, default=Path.home() / ".helix" / "scores.sqlite3")
    args = parser.parse_args()
    args.db.parent.mkdir(parents=True, exist_ok=True)
    with make_server((args.host, args.port), args.db) as app:
        print(f"Helix on http://{args.host}:{app.server_port}", flush=True)
        app.serve_forever()
