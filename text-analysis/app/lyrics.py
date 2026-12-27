"""Pure helpers for normalizing faster-whisper output into the lyrics document."""

from __future__ import annotations

from typing import Any, Iterable


def resolve_language(value: str | None) -> str | None:
    """Return an explicit language code or None for auto-detection."""
    if value is None:
        return None
    normalized = value.strip().lower()
    if not normalized or normalized == "auto":
        return None
    return normalized


def _time_seconds(value: Any) -> float:
    try:
        return max(0.0, float(value))
    except (TypeError, ValueError):
        return 0.0


def build_lyrics_document(
    segments: Iterable[dict[str, Any]],
    language: str | None = None,
) -> dict[str, Any]:
    lines: list[dict[str, Any]] = []
    text_parts: list[str] = []

    for segment in segments:
        text = str(segment.get("text") or "").strip()
        if not text:
            continue
        start = round(_time_seconds(segment.get("start")), 3)
        end = round(max(start, _time_seconds(segment.get("end"))), 3)
        lines.append({"text": text, "start": start, "end": end, "words": []})
        text_parts.append(text)

    document: dict[str, Any] = {
        "text": "\n".join(text_parts).strip(),
        "lines": lines,
        "words": [],
    }
    if language:
        document["language"] = language
    return document
