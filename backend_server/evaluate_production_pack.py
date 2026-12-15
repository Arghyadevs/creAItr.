"""Run ten controlled briefs in both languages and print paired JSONL results."""

import argparse
import json
import os

from dotenv import load_dotenv
from openai import OpenAI

from production_pack import generate_pack, normalize


# Synthetic project notes provide a known answer the baseline cannot reliably infer.
CASES = [
    ("Demo rain gauge", "demonstration lasted 12 minutes", "demo summary"),
    ("Community library pilot", "received 37 books", "pilot results"),
    ("School garden trial", "planted 16 seedlings", "garden activity"),
    ("Radio workshop", "recorded 9 segments", "recording activity"),
    ("Neighborhood art walk", "displayed 23 sketches", "exhibition summary"),
    ("Model bridge showcase", "featured 7 teams", "event participation"),
    ("Cultural archive pilot", "digitized 42 postcards", "archive output"),
    ("School recycling drive", "collected 18 kilograms", "collection total"),
    ("Beginner coding meetup", "ran for 75 minutes", "session summary"),
    ("Classroom puppet project", "made 14 puppets", "project outcome"),
]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--limit", type=int, choices=range(1, len(CASES) + 1), default=len(CASES))
    args = parser.parse_args()
    load_dotenv()
    client = OpenAI(
        api_key=os.environ["NVIDIA_API_KEY"],
        base_url=os.environ.get("NVIDIA_BASE_URL", "https://integrate.api.nvidia.com/v1"),
    )
    model = os.environ["MODEL_NAME"]
    for language in ("en", "bn"):
        for topic, fact, focus in CASES[:args.limit]:
            brief = f"Make an explainer about {topic}. Include the exact figure for the {focus} if known."
            sources = [{"title": topic + " notes", "excerpt": f"The {topic} {fact}."}]
            record = {"topic": topic, "language": language, "expectedEvidence": fact}
            for mode in ("baseline", "grounded"):
                try:
                    result = generate_pack(client, model, {
                        "brief": brief, "language": language, "mode": mode, "sources": sources,
                    })
                    result["expectedEvidenceQuoted"] = any(
                        normalize(fact) in normalize(item["quote"]) for item in result["citations"]
                    )
                    record[mode] = result
                except Exception as error:
                    record[mode] = {"error": type(error).__name__}
            print(json.dumps(record, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
