"""Mappers from the workbook tables onto the TypeScript shapes in src/lib/vanguard-data.ts
(Client, PlanHealth, Nba, CrmCard), plus the small formatting helpers they share."""
from __future__ import annotations

import json
import re
from db.vanguard_db import Connection
from datetime import date, datetime

from fastapi import HTTPException

from db.vanguard_db import AS_OF, one, rows


# ---------- formatting helpers ----------

def _json_list(v: str | None) -> list:
    if not v:
        return []
    try:
        out = json.loads(v)
        return out if isinstance(out, list) else [out]
    except json.JSONDecodeError:
        return [v]


def _dt(v: str) -> datetime:
    return datetime.fromisoformat(v.replace("Z", "+00:00"))


def _d(v: str) -> date:
    return date.fromisoformat(v[:10])


def relative_when(ts: str) -> str:
    days = (AS_OF - _dt(ts).date()).days
    if days <= 0:
        return "Today"
    if days == 1:
        return "1 day ago"
    if days < 7:
        return f"{days} days ago"
    if days < 30:
        w = days // 7
        return f"{w} week{'s' if w > 1 else ''} ago"
    m = days // 30
    return f"{m} month{'s' if m > 1 else ''} ago"


def fmt_long(v: str | None) -> str:
    return _d(v).strftime("%b %d, %Y").replace(" 0", " ") if v else "—"


def fmt_short(v: str | None) -> str:
    return _d(v).strftime("%b %d").replace(" 0", " ") if v else "—"


def quarter(ts: str) -> str:
    d = _dt(ts)
    return f"Q{(d.month - 1) // 3 + 1} {d.year}"


def hashtag(theme: str) -> str:
    return "#" + "".join(w[:1].upper() + w[1:] for w in re.split(r"[^A-Za-z0-9]+", theme) if w)


def sentences(text: str | None) -> list[str]:
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+", text or "") if s.strip()]


def severity(score: int | None) -> str:
    s = score or 0
    return "High" if s >= 70 else "Medium" if s >= 40 else "Low"


# ---------- client resolution ----------

def resolve(conn: Connection, key: str) -> tuple[str, str]:
    """Accept a frontend id (e.g. "meridian") or an Excel UUID; return (uuid, public id)."""
    m = one(conn, "SELECT client_id FROM client_map WHERE frontend_id = %s", (key,))
    if m:
        return m["client_id"], key
    alias = one(conn, "SELECT frontend_id FROM client_map WHERE client_id = %s", (key,))
    if one(conn, "SELECT 1 FROM clients WHERE id = %s", (key,)):
        return key, alias["frontend_id"] if alias else key
    raise HTTPException(404, f"Unknown client '{key}'")


def mapped_clients(conn: Connection) -> list[tuple[str, str]]:
    return [(r["client_id"], r["frontend_id"]) for r in rows(conn, "SELECT * FROM client_map ORDER BY frontend_id")]


# ---------- mappers onto vanguard-data.ts shapes ----------

def client_type(c: dict, rfp: dict | None) -> str:
    if c["status"] == "current":
        return "Current Client"
    return "Active RFP Prospect" if rfp else "Predictive Lead"


def client_tier(c: dict) -> str:
    if c["status"] == "current":
        return f"Vanguard {c['tier']} · {c['plan_type']}"
    return f"Prospect — {c['tier']} {'DC' if c['tier'] == 'Mega' else 'Market'}"


def build_client(conn: Connection, uuid: str, public_id: str) -> dict:
    c = one(conn, "SELECT * FROM clients WHERE id = %s", (uuid,))
    if not c:
        raise HTTPException(404, f"Unknown client '{uuid}'")
    consultant = one(conn, "SELECT firm_name FROM consultants WHERE id = %s", (c["consultant_id"],)) if c["consultant_id"] else None
    score = one(conn, "SELECT * FROM client_scores WHERE client_id = %s ORDER BY scored_at DESC LIMIT 1", (uuid,)) or {}
    rfp = one(conn, "SELECT * FROM rfps WHERE client_id = %s ORDER BY due_date LIMIT 1", (uuid,))
    sigs = rows(conn, "SELECT * FROM signals WHERE client_id = %s ORDER BY occurred_at DESC", (uuid,))
    past = rows(conn, "SELECT * FROM meetings WHERE client_id = %s AND transcript IS NOT NULL ORDER BY starts_at DESC", (uuid,))
    latest = past[0] if past else None

    propensity = score.get("propensity_score") or 0
    # Prospects have no attrition score; fall back to deal risk = inverse of propensity.
    risk = score.get("attrition_risk_score")
    risk = risk if risk is not None else max(0, 100 - propensity)
    drivers = [d for d in _json_list(score.get("risk_drivers")) if not str(d).startswith("No material")]

    signals = [
        {"id": s["id"], "source": s["source"], "title": s["title"], "detail": s["detail"] or "",
         "when": relative_when(s["occurred_at"]), "tone": s["tone"]}
        for s in sigs[:6]
    ]

    risks = [{"label": d, "severity": severity(risk)} for d in drivers]
    risks += [{"label": s["title"], "severity": "Medium"} for s in sigs if s["tone"] == "risk" and s["title"] not in drivers]
    if not risks:
        risks = [{"label": "No material risks identified", "severity": "Low"}]

    if latest:
        summary = sentences(latest["summary"])
        themes = [hashtag(t) for t in _json_list(latest["themes"])]
        transcript, notes = latest["transcript"], latest["notes"] or ""
    else:
        summary = [f"{s['title']}." for s in sigs[:3]] or ["No meetings or signals logged yet."]
        themes = ["#Prospecting"]
        transcript, notes = "No calls logged yet. Paste a transcript or use typed notes.", "No meetings yet."

    story = []
    if latest:
        story.append(sentences(latest["summary"])[0])
    story += [f"{s['title']}: {s['detail']}" for s in sigs[:2]]
    if rfp:
        story.append(f"RFP stage: {rfp['stage']} ({rfp['draft_completion_pct'] or 0}% drafted), due {fmt_long(rfp['due_date'])}.")

    history = [
        {"id": m["id"], "date": quarter(m["starts_at"]),
         "title": m["title"].split(" - ", 1)[-1], "summary": m["notes"] or (sentences(m["summary"]) or [""])[0],
         "themes": [hashtag(t) for t in _json_list(m["themes"])], "sentiment": m["sentiment_score"] or 0}
        for m in past[:4]
    ]

    return {
        "id": public_id, "sourceId": uuid, "name": c["name"], "type": client_type(c, rfp), "aum": round((c["aum_usd"] or 0) / 1_000_000),
        "participants": c["participants"] or 0, "consultant": consultant["firm_name"] if consultant else "Direct", "tier": client_tier(c),
        "propensity": propensity, "risk": risk, "crmCompleteness": score.get("crm_completeness_pct") or 0,
        "closeDate": fmt_long(c["expected_close_date"] or (rfp or {}).get("due_date")),
        "storyline": " ".join(story) or "No activity recorded yet.",
        "riskDrivers": drivers or ["No material risk drivers detected"],
        "signals": signals, "transcript": transcript, "notes": notes,
        "analysis": {"summary": summary, "themes": themes, "risks": risks[:4]},
        "history": history,
    }


def build_plan_health(conn: Connection, uuid: str) -> dict:
    h = one(conn, "SELECT * FROM plan_health_snapshots WHERE client_id = %s ORDER BY as_of_date DESC LIMIT 1", (uuid,))
    c = one(conn, "SELECT aum_usd, participants FROM clients WHERE id = %s", (uuid,))
    if not h or not c:
        raise HTTPException(404, f"No plan health data for client '{uuid}'")
    # Workbook fees are in bps of AUM; the UI shows annual $ per participant.
    per_head = (c["aum_usd"] or 0) / max(c["participants"] or 1, 1) / 10_000
    return {
        "participation": round(h["participation_rate_pct"]), "deferral": round(h["avg_deferral_pct"], 1),
        "match": h["employer_match_formula"], "loanUsage": round(h["loan_usage_pct"]),
        "satisfaction": round(h["participant_satisfaction_pct"]), "slaOnTime": round(h["sla_on_time_pct"]),
        "openCases": h["open_service_cases"], "recordFee": round(h["recordkeeping_fee_bps"] * per_head),
        "peerFee": round(h["peer_median_fee_bps"] * per_head), "expenseRatio": h["avg_expense_ratio_pct"],
        "lastFeeReview": _d(h["last_fee_review_date"]).strftime("%b %Y") if h["last_fee_review_date"] else "—",
        "asOf": h["as_of_date"], "recordFeeBps": h["recordkeeping_fee_bps"], "peerFeeBps": h["peer_median_fee_bps"],
    }


def build_nbas(conn: Connection, uuid: str, public_id: str) -> list[dict]:
    return [
        {"id": n["id"], "clientId": public_id, "action": n["action"], "outcome": n["expected_outcome"] or "",
         "priority": n["priority"], "due": fmt_short(n["due_date"]), "done": n["completed_at"] is not None}
        for n in rows(conn, "SELECT * FROM next_best_actions WHERE client_id = %s ORDER BY completed_at IS NOT NULL, due_date", (uuid,))
    ]


def build_crm_cards(conn: Connection, uuid: str, public_id: str) -> list[dict]:
    return [
        {"id": k["id"], "clientId": public_id, "insight": k["insight"], "target": k["target_entity"],
         "field": k["field_name"], "value": k["proposed_value"] or "", "status": k["status"]}
        for k in rows(conn, "SELECT * FROM crm_update_suggestions WHERE client_id = %s ORDER BY status = 'pending' DESC, synced_at DESC", (uuid,))
    ]
