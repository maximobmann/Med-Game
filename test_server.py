import concurrent.futures
import json
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from server import make_server, today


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
