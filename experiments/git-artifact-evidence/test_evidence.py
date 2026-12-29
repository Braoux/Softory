import unittest

from evidence import (MAX_BYTES, actual_fixture, canonical, expected_payload, negative_controls,
                      verify, wrap)


CONTEXT = {"checkout": "1" * 40, "prBase": "2" * 40, "prHead": "3" * 40, "git": "fixture",
           "python": "fixture", "arch": "fixture", "platform": "linux",
           "producerCommand": ["fixed-producer"], "verifierCommand": ["fixed-verifier"]}


class EvidenceTest(unittest.TestCase):
    def test_actual_git_objects_equal_independent_reconstruction(self):
        actual = actual_fixture(CONTEXT)
        expected = expected_payload(CONTEXT)
        self.assertEqual(actual, expected)
        self.assertEqual(actual["candidate"]["parent"], actual["base"]["commit"])
        self.assertEqual(actual["marker"], actual["candidate"]["commit"])
        self.assertEqual(actual["observedHead"], actual["candidate"]["commit"])
        self.assertTrue(actual["clean"])
        self.assertEqual(actual["remotes"], [])
        self.assertFalse(actual["githubPrCreated"])
        self.assertEqual(verify(canonical(wrap(actual)), CONTEXT), None)

    def test_exact_baseline_only_and_rehashed_tamper(self):
        raw = canonical(wrap(expected_payload(CONTEXT)))
        self.assertEqual(verify(raw, CONTEXT), None)
        self.assertLess(len(raw), MAX_BYTES)
        self.assertEqual(negative_controls(raw, CONTEXT), 10)
        self.assertEqual(verify(raw, {**CONTEXT, "checkout": "4" * 40}), "fixture")

    def test_malformed_and_duplicate_keys_refused(self):
        self.assertEqual(verify(b'{"payload":{},"payload":{},"sha256":"x"}', CONTEXT), "json")
        self.assertEqual(verify(b'{"payload":NaN,"sha256":"x"}', CONTEXT), "json")
        self.assertEqual(verify(b"\xff", CONTEXT), "json")
        self.assertEqual(verify(b"x" * (MAX_BYTES + 1), CONTEXT), "size")


if __name__ == "__main__":
    unittest.main()
