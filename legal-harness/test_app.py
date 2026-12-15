import unittest
from app import run_agents, validate_request

class HarnessTests(unittest.TestCase):
    def test_pipeline(self):
        calls = []
        def fake(role, instruction, data, json_mode=False):
            calls.append(role)
            if role == "Research Agent":
                return {"evidence":[{"source_id":"S1","quote":"This exact sentence is supplied.","claim":"test"},
                                     {"source_id":"S1","quote":"Invented quotation","claim":"bad"}],"gaps":[]}
            if role == "Drafting Agent":
                self.assertEqual(len(data["evidence"]), 1)
                return "Draft [S1] [S9]"
            return "Review required"
        r = run_agents({"task":"Test","sources":[{"title":"Synthetic","text":"This exact sentence is supplied."}]}, fake)
        self.assertEqual(calls, ["Research Agent", "Drafting Agent", "Review Agent"])
        self.assertEqual(r["research"]["rejected_quotes"], 1)
        self.assertEqual(r["checks"]["unknown_citations"], ["S9"])
        self.assertEqual(r["status"], "needs_attorney_review")
        self.assertFalse(r["checks"]["external_source_authenticity_verified"])
    def test_empty_task(self):
        with self.assertRaises(ValueError):
            validate_request({"task":" "})
    def test_no_sources(self):
        def fake(role, *args):
            return {"evidence": [], "gaps": ["no sources"]} if role == "Research Agent" else "Draft only"
        self.assertTrue(run_agents({"task":"Test"}, fake)["checks"]["no_evidence"])

if __name__ == "__main__":
    unittest.main()
