import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.lyrics import build_lyrics_document, resolve_language


class LyricsDocumentTests(unittest.TestCase):
    def test_builds_line_timestamps_and_skips_blank_segments(self) -> None:
        document = build_lyrics_document(
            [
                {"text": "  Привет  ", "start": 1.23456, "end": 2.34567},
                {"text": "   ", "start": 3.0, "end": 4.0},
                {"text": "Мир", "start": 5.0, "end": 4.0},
            ],
            language="ru",
        )

        self.assertEqual(document["text"], "Привет\nМир")
        self.assertEqual(document["language"], "ru")
        self.assertEqual(document["words"], [])
        self.assertEqual(
            document["lines"],
            [
                {
                    "text": "Привет",
                    "start": 1.235,
                    "end": 2.346,
                    "words": [],
                },
                {
                    "text": "Мир",
                    "start": 5.0,
                    "end": 5.0,
                    "words": [],
                },
            ],
        )

    def test_omits_language_when_unknown(self) -> None:
        document = build_lyrics_document([{"text": "Hello", "start": 0, "end": 1}])

        self.assertNotIn("language", document)

    def test_resolves_auto_language_to_detection(self) -> None:
        self.assertIsNone(resolve_language(None))
        self.assertIsNone(resolve_language(""))
        self.assertIsNone(resolve_language(" auto "))
        self.assertEqual(resolve_language(" RU "), "ru")


if __name__ == "__main__":
    unittest.main()
