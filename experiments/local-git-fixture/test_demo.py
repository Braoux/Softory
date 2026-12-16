import unittest

from demo import run_fixture


class LocalFixtureTest(unittest.TestCase):
    def test_matched_expected_head_produces_only_local_marker(self):
        result = run_fixture()
        self.assertNotEqual(result["base"], result["expectedHead"])
        self.assertEqual(result["expectedHead"], result["observedHead"])
        self.assertEqual(result["outcome"], "fixture:matched")
        self.assertTrue(result["markerCreated"])
        self.assertFalse(result["githubPrCreated"])

    def test_intervening_commit_refuses_and_does_not_create_marker(self):
        result = run_fixture(intervening_commit=True)
        self.assertNotEqual(result["expectedHead"], result["observedHead"])
        self.assertEqual(result["outcome"], "fixture:stale-head-refused")
        self.assertFalse(result["markerCreated"])
        self.assertFalse(result["githubPrCreated"])


if __name__ == "__main__":
    unittest.main()
