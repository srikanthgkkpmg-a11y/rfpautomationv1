"""
Lightweight post-processing for Requirements Parsing output.

Trusts LLM classifications — only normalizes whitespace, deduplicates,
and checks whether extracted text appears in the source document.
"""

from __future__ import annotations

from difflib import SequenceMatcher
from typing import Any

_MIN_TEXT_LEN = 12


def _collapse_ws(text: str) -> str:
    return " ".join((text or "").split())


def _normalize_key(text: str) -> str:
    lowered = _collapse_ws(text).lower()
    return "".join(ch for ch in lowered if ch.isalnum())


def verify_text_in_source(text: str, document: str) -> tuple[bool, float]:
    """Return (verified, confidence 0–1) that item text appears in the RFP."""
    raw = (text or "").strip()
    if not raw or not document:
        return False, 0.0

    if raw in document:
        return True, 1.0

    norm_text = _collapse_ws(raw).lower()
    norm_doc = _collapse_ws(document).lower()
    if norm_text and norm_text in norm_doc:
        return True, 0.95

    if len(norm_text) >= 24 and norm_text[:24] in norm_doc:
        return True, 0.85

    words = [w for w in norm_text.split() if len(w) > 3]
    if len(words) >= 4:
        doc_words = set(norm_doc.split())
        overlap = sum(1 for w in words if w in doc_words) / len(words)
        if overlap >= 0.88:
            return True, overlap

    if len(norm_text) >= 40:
        sample = norm_doc[:200_000]
        best = 0.0
        step = max(20, len(norm_text) // 4)
        for i in range(0, max(1, len(sample) - len(norm_text)), step):
            chunk = sample[i : i + len(norm_text) + 40]
            best = max(best, SequenceMatcher(None, norm_text, chunk).ratio())
            if best >= 0.88:
                return True, best
        if best >= 0.82:
            return True, best

    return False, 0.0


def _is_noise(text: str) -> bool:
    cleaned = _collapse_ws(text)
    if len(cleaned) < _MIN_TEXT_LEN:
        return True
    if cleaned and all(not ch.isalnum() for ch in cleaned):
        return True
    return False


def _dedupe_items(items: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], int]:
    seen: set[str] = set()
    deduped: list[dict[str, Any]] = []
    removed = 0
    for item in items:
        key = _normalize_key(str(item.get("text", "")))
        if not key or key in seen:
            removed += 1
            continue
        seen.add(key)
        deduped.append(item)
    return deduped, removed


def _ensure_unique_ids(items: list[dict[str, Any]]) -> None:
    counts: dict[str, int] = {}
    for item in items:
        iid = str(item.get("item_id", "")).strip() or "R-000"
        if iid in counts:
            counts[iid] += 1
            item["item_id"] = f"{iid}-{counts[iid]}"
        else:
            counts[iid] = 0


def postprocess_requirements_items(
    items: list[dict[str, Any]],
    document_text: str,
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """
    Normalize and verify LLM-extracted checklist items without re-classifying them.
    Returns (processed_items, quality_report).
    """
    validation_errors: list[str] = []
    working = [dict(i) for i in items if isinstance(i, dict)]

    before = len(working)
    working = [i for i in working if not _is_noise(str(i.get("text", "")))]
    dropped_noise = before - len(working)
    if dropped_noise:
        validation_errors.append(f"Dropped {dropped_noise} noise/too-short item(s).")

    working, dup_removed = _dedupe_items(working)
    if dup_removed:
        validation_errors.append(f"Removed {dup_removed} duplicate item(s).")

    verified_count = 0
    for item in working:
        text = _collapse_ws(str(item.get("text", "")))
        item["text"] = text
        item["section"] = _collapse_ws(str(item.get("section", ""))) or "General"

        verified, confidence = verify_text_in_source(text, document_text)
        item["source_verified"] = verified
        item["source_match_score"] = round(confidence, 2)

        if verified:
            verified_count += 1
        else:
            validation_errors.append(
                f"Unverified source text for {item.get('item_id', '?')}: "
                f"{text[:80]}{'…' if len(text) > 80 else ''}"
            )

    _ensure_unique_ids(working)

    total = len(working)
    unverified = total - verified_count
    coverage = round((verified_count / total) * 100) if total else 0

    quality = {
        "verified_count": verified_count,
        "unverified_count": unverified,
        "coverage_pct": coverage,
        "duplicates_removed": dup_removed,
        "noise_dropped": dropped_noise,
    }

    if total == 0 and document_text.strip():
        validation_errors.append("No checklist items extracted — document may need re-parse.")
    elif unverified > 0:
        validation_errors.insert(
            0,
            f"{unverified} of {total} item(s) could not be matched verbatim to the source document.",
        )

    return working, {
        "validation_errors": validation_errors[:50],
        "quality": quality,
    }
