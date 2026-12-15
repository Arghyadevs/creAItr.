import json
import unittest
from types import SimpleNamespace
from unittest.mock import MagicMock

from production_pack import PackInputError, generate_pack


class PackTests(unittest.TestCase):
    def setUp(self):
        self.client = MagicMock()
        self.create = self.client.with_options.return_value.chat.completions.create
        self.data = {
            "brief": "A video about the demo water test",
            "language": "bn",
            "mode": "grounded",
            "sources": [{
                "title": "Test notes",
                "url": "https://example.com/notes",
                "excerpt": "The water test ran for exactly twelve minutes.",
            }],
        }

    def respond(self, text, citations):
        self.create.return_value = SimpleNamespace(choices=[
            SimpleNamespace(message=SimpleNamespace(content=json.dumps({
                "text": text, "citations": citations,
            }))),
        ])

    def test_links_only_quotes_found_in_selected_sources(self):
        self.respond("পরীক্ষাটি বারো মিনিট চলেছিল। [S1] [S2]", [
            {"id": "S1", "quote": "ran for exactly twelve minutes"},
            {"id": "S2", "quote": "a made-up citation"},
        ])
        pack = generate_pack(self.client, "model", self.data)
        self.assertEqual([source["id"] for source in pack["citations"]], ["S1"])
        self.assertEqual(pack["unverifiedMarkers"], ["S2"])
        prompt = json.loads(self.create.call_args.kwargs["messages"][1]["content"])
        self.assertEqual(prompt["language"], "Bengali (বাংলা)")

    def test_prompt_only_has_no_source_evidence(self):
        self.respond("An explainer draft", [])
        data = {**self.data, "language": "en", "mode": "baseline"}
        result = generate_pack(self.client, "model", data)
        prompt = json.loads(self.create.call_args.kwargs["messages"][1]["content"])
        self.assertEqual(prompt, {"language": "English", "brief": data["brief"], "evidence": []})
        self.assertEqual(result["citations"], [])

    def test_urls_are_validated_before_generation(self):
        self.data["sources"][0]["url"] = "file:///example"
        with self.assertRaises(PackInputError):
            generate_pack(self.client, "model", self.data)
        self.create.assert_not_called()


if __name__ == "__main__":
    unittest.main()
