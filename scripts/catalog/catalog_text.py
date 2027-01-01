"""Shared display text and market slug normalization."""
import re


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", text.lower().replace("&", "and")).strip("_")


def clean_stats(lines: list[str] | str) -> str:
    if isinstance(lines, str):
        lines = [lines]
    cleaned: list[str] = []
    seen_segments: set[str] = set()
    for line in lines:
        raw_text = re.sub(r"<[^>]+>", "", str(line))
        segments = [re.sub(r"\s+", " ", s).strip() for s in re.split(r"\\n|\n", raw_text)]
        kept = [s for s in segments if s and s not in seen_segments]
        if not kept:
            continue
        seen_segments.update(kept)
        cleaned.append(" ".join(kept))
    return "；".join(cleaned)
