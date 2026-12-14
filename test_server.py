import concurrent.futures
import json
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import server
from server import make_server, today

server.ITERATIONS = 1000  # Keep the suite fast; production uses the full count.


class ScoresTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        httpd = make_server(("127.0.0.1", 0), Path(tmp.name) / "scores.db")
        self.addCleanup(httpd.server_close)
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        self.addCleanup(httpd.shutdown)
        self.address = f"http://127.0.0.1:{httpd.server_port}"
        self.url = self.address + "/api/scores?day="

    def sample(self, total=None, char="a", day=None):
        body = json.dumps(dict(token=char * 32, total=total)).encode() if total is not None else None
        req = Request(self.url + str(today() if day is None else day), data=body,
                      headers={"Content-Type": "application/json"})
        with urlopen(req) as reply:
            return json.load(reply)

    def call(self, route, body=None, token=None, status=200):
        headers = {"Content-Type": "application/json"}
        if token:
            headers["Authorization"] = "Bearer " + token
        req = Request(self.address + "/api/" + route, data=None if body is None else json.dumps(body).encode(), headers=headers)
        try:
            with urlopen(req) as reply:
                self.assertEqual(reply.status, status)
                return json.load(reply)
        except HTTPError as e:
            body = e.read()
            self.assertEqual(e.code, status, body)
            return json.loads(body)

    def test_counts_first_only(self):
        with concurrent.futures.ThreadPoolExecutor(4) as pool:
            list(pool.map(self.sample, [0] * 8))
        self.assertEqual(self.sample(1050), {"0": 1})
        self.assertEqual(self.sample(1050, "b"), {"0": 1, "1050": 1})
        self.assertEqual(self.sample(1050, "c"), {"0": 1, "1050": 2})
        self.assertEqual(self.sample(day=today()-1), {})

    def test_rejects_impossible_values(self):
        for n in (True, -1, 5, 1045, 1055, "100"):
            with self.assertRaises(HTTPError):
                self.sample(n)
        self.assertEqual(self.sample(), {})
        with self.assertRaises(HTTPError):
            urlopen(self.address + "/scores.db")

    def test_accounts(self):
        made = self.call("register", {"name": "rex", "password": "correct horse", "handle": "Dr Rex", "seed": "a1b2c3d4e5f60718"}, status=201)
        self.assertEqual(made["profile"]["handle"], "Dr Rex")
        self.assertEqual(made["profile"]["seed"], "a1b2c3d4e5f60718")
        self.call("register", {"name": "REX", "password": "another one"}, status=409)
        self.call("register", {"name": "x", "password": "correct horse"}, status=400)
        self.call("register", {"name": "short", "password": "1234"}, status=400)
        self.call("login", {"name": "rex", "password": "wrong password"}, status=401)
        token = self.call("login", {"name": "Rex", "password": "correct horse"})["token"]
        self.assertEqual(self.call("me", token=token)["profile"]["name"], "rex")
        self.call("me", token="nonsense", status=401)
        self.assertEqual(self.call("me", {"handle": "  Doctor   Rex "}, token=token)["profile"]["handle"], "Doctor Rex")
        self.call("me", {"handle": "<"}, token=token, status=400)
        self.call("logout", {}, token=token)
        self.call("me", token=token, status=401)

    def test_results_are_rescored(self):
        token = self.call("register", {"name": "ana", "password": "long enough", "seed": "a1b2c3d4e5f60718"}, status=201)["token"]
        live = today()
        rounds = [
            {"day": live, "mode": "ranked", "tiers": [5, 0, -1, 2, -2, 3, 0], "labels": ["Liver"], "at": 1, "score": 1050,
             "drops": [{"id": "original-helix", "case": 0}]},
            {"day": 0, "mode": "archive", "tiers": [5] * 7, "at": 2},
        ]
        profile = self.call("results", {"results": rounds, "legacy": {"points": 900, "robots": 2}}, token=token)["profile"]
        mine = profile["results"][str(live)]
        self.assertEqual(mine["score"], 150 + 10 + 50 + 75 + 10)
        self.assertEqual(mine["drops"], [d for d in (server.roll("a1b2c3d4e5f60718", live, i, t) for i, t in enumerate(mine["tiers"])) if d])
        self.assertEqual(len(profile["results"]["0"]["drops"]), 7)  # The robot always drops.
        self.assertEqual(profile["legacy"], {"points": 900, "robots": 2})
        # The first finished round of a day stays.
        again = self.call("results", {"results": [{"day": live, "mode": "ranked", "tiers": [5] * 7, "at": 3}]}, token=token)["profile"]
        self.assertEqual(again["results"][str(live)]["score"], 295)
        for bad in ({"day": live + 1, "tiers": [0] * 7}, {"day": live, "tiers": [0] * 6}, {"day": live, "tiers": [6] * 7},
                    {"day": server.ARCHIVE_FROM - 1, "tiers": [0] * 7}, {"day": live, "tiers": [True] * 7}):
            self.call("results", {"results": [bad]}, token=token, status=400)
        self.call("results", {"results": []}, status=401)

    def test_boards(self):
        players = []
        for name, tiers in (("ann", [5] * 7), ("bob", [0] * 7), ("cat", [5] * 7), ("dan", [2] * 7)):
            token = self.call("register", {"name": name, "password": "password1"}, status=201)["token"]
            self.call("results", {"results": [{"day": today(), "mode": "ranked", "tiers": tiers, "at": len(players)}]}, token=token)
            players.append(token)
        # An archive round never enters the daily board or the ladder.
        self.call("results", {"results": [{"day": -3, "mode": "ranked", "tiers": [5] * 7}]}, token=players[1])
        board = self.call("board?day=" + str(today()), token=players[3])
        self.assertEqual([(e["rank"], e["handle"], e["score"]) for e in board["entries"]],
                         [(1, "ann", 1050), (1, "cat", 1050), (3, "dan", 350), (4, "bob", 70)])
        self.assertEqual(board["you"]["handle"], "dan")
        ladder = self.call("ladder")
        self.assertEqual([e["handle"] for e in ladder["entries"]][:2], ["ann", "cat"])
        self.assertEqual(ladder["entries"][0]["rating"], 1090)
        self.assertIsNone(ladder["you"])

    def test_login_limit(self):
        self.call("register", {"name": "eve", "password": "password1"}, status=201)
        for _ in range(20):
            self.call("login", {"name": "eve", "password": "wrong guess"}, status=401)
        self.call("login", {"name": "eve", "password": "password1"}, status=429)


class RulesTest(unittest.TestCase):
    # Rolls and ratings must match specimens.js and profile.js exactly.
    def test_rolls_match_browser(self):
        vectors = [
            ("a1b2c3d4e5f60718", 0, 0, 5, {"id": "smokers-lung", "grade": 1, "gilded": False, "case": 0}),
            ("a1b2c3d4e5f60718", 3, 2, 5, {"id": "gallstones", "grade": 0, "gilded": False, "case": 2}),
            ("0011223344556677", -4, 6, 5, {"id": "finger-bone", "grade": 0, "gilded": False, "case": 6}),
            ("0011223344556677", 12, 1, 4, None),
            ("ffeeddccbbaa9988", 1, 0, 0, None),
            ("beef1234beef1234", 4, 4, 2, {"id": "phage", "grade": 2, "gilded": False, "case": 4}),
            ("adc4fab2ab12", -6, 5, 4, {"id": "tapeworm", "grade": 1, "gilded": True, "case": 5}),
            ("56e27d59ab12", 13, 6, 5, {"id": "original-helix", "grade": 5, "gilded": False, "case": 6}),
        ]
        for seed, day, index, tier, expected in vectors:
            self.assertEqual(server.roll(seed, day, index, tier), expected)
        self.assertIsNone(server.roll("a1b2c3d4e5f60718", 0, 0, -1))

    def test_rating(self):
        self.assertEqual(server.rating_of([300, 300, 300, 300, 300, 450, 90, 1050, 0, 620]), (1264, 10))
        self.assertEqual(server.rating_of([]), (1000, 0))
