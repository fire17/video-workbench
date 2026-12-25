import copy
import unittest
from compare import compare


class ComparisonTest(unittest.TestCase):
    def setUp(self):
        self.baseline = {
            "build": "fixture-a", "condition": "example", "exposure": "regression",
            "trials": [
                {"id": "q", "kind": "answer", "ok": True, "ms": 900},
                {"id": "q2", "kind": "answer", "ok": False, "ms": None},
                {"id": "s", "kind": "cut", "ok": True, "ms": 250},
                {"id": "e", "kind": "ignore", "ok": True, "ms": None},
            ],
        }
        self.new = copy.deepcopy(self.baseline)
        self.new["build"] = "fixture-b"

    def test_reordered_and_recovered(self):
        self.new["trials"][1].update(ok=True, ms=880)
        self.new["trials"].reverse()
        result = compare(self.baseline, self.new)
        self.assertFalse(result["regression"])
        self.assertEqual(result["groups"]["answer"]["penalized_p95_ms"], [10000, 900])

    def test_changed_conditions_and_invalid_measurements(self):
        for key, value in (("exposure", "unseen"), ("condition", "other"), ("trials", []),
                           ("trials", self.new["trials"][1:])):
            with self.assertRaises(ValueError):
                compare(self.baseline, {**self.new, key: value})
        for ms in (float("nan"), None, -1, True, 10001):
            self.new["trials"][0]["ms"] = ms
            with self.assertRaises(ValueError):
                compare(self.baseline, self.new)
        self.new["trials"][0].update(ms=100, id="s")
        with self.assertRaises(ValueError):
            compare(self.baseline, self.new)

    def test_tail_and_new_failures(self):
        for index, update in ((2, dict(ms=260)), (3, dict(ok=False)), (0, dict(ok=False, ms=None))):
            new = copy.deepcopy(self.new)
            new["trials"][index].update(**update)
            self.assertTrue(compare(self.baseline, new)["regression"])


if __name__ == "__main__":
    unittest.main()
