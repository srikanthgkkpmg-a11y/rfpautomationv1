"""Territory Scorecard payload, computed per logged-in sales rep from the workbook tables.

Every user's territory is their own assigned book, including managers.
The "team" section covers all reps, without manager or region filtering.
"""
from __future__ import annotations

import json
from db.vanguard_db import Connection
from collections import defaultdict
from datetime import date, timedelta
from typing import Any

# Quarters counted as the fiscal year being scored.
FISCAL_YEAR = "2026"
PRIORITY_ORDER = {"High": 0, "Medium": 1, "Low": 2}


def _marks(items: list[Any]) -> str:
    return ",".join(["%s"] * len(items))


def _q(conn: Connection, sql: str, params: list[Any] | tuple = ()) -> list[dict[str, Any]]:
    return [dict(r) for r in conn.execute(sql, params).fetchall()]


def _short(v: str | None) -> str:
    return date.fromisoformat(v[:10]).strftime("%b %d").replace(" 0", " ") if v else "—"


def _json_list(v: str | None) -> list[str]:
    try:
        out = json.loads(v or "[]")
        return [str(x) for x in out] if isinstance(out, list) else [str(out)]
    except json.JSONDecodeError:
        return []


def _latest_by_client(conn: Connection, table: str, order_col: str, client_ids: list[str]) -> dict[str, dict[str, Any]]:
    if not client_ids:
        return {}
    out: dict[str, dict[str, Any]] = {}
    for r in _q(conn, f"SELECT * FROM {table} WHERE client_id IN ({_marks(client_ids)}) ORDER BY {order_col} ASC", client_ids):
        out[r["client_id"]] = r  # ascending order, so the last row per client wins
    return out


def _rep_stats(conn: Connection, rep: dict[str, Any]) -> dict[str, Any]:
    sr = _q(conn, "SELECT * FROM sales_results WHERE rep_id = %s ORDER BY quarter", (rep["id"],))
    year = [r for r in sr if r["quarter"].startswith(FISCAL_YEAR)]
    last4 = sr[-4:]
    won, lost = sum(r["deals_won"] or 0 for r in last4), sum(r["deals_lost"] or 0 for r in last4)
    return {
        "name": rep["full_name"],
        "region": rep["region"],
        "attainment": round(100 * sum(r["actual_usd"] for r in year) / rep["annual_quota_usd"]) if rep["annual_quota_usd"] else 0,
        "winRate": round(100 * won / (won + lost)) if won + lost else 0,
        "pipeline": round((sr[-1]["pipeline_usd"] if sr else 0) / 1e9, 1),
        "cycle": round(sum(r["avg_cycle_days"] or 0 for r in last4) / len(last4)) if last4 else 0,
    }


def build_scorecard(conn: Connection, rep: dict[str, Any], as_of: date) -> dict[str, Any]:
    scope_reps = [rep]
    rep_ids = [r["id"] for r in scope_reps]
    quota = sum(r["annual_quota_usd"] or 0 for r in scope_reps)

    clients = _q(
        conn,
        f"""SELECT c.*, k.firm_name AS consultant FROM clients c LEFT JOIN consultants k ON k.id = c.consultant_id
            WHERE c.rep_id IN ({_marks(rep_ids)}) ORDER BY c.aum_usd DESC""",
        rep_ids,
    )
    current = [c for c in clients if c["status"] == "current"]
    prospects = [c for c in clients if c["status"] != "current"]
    cids = [c["id"] for c in clients]
    scores = _latest_by_client(conn, "client_scores", "scored_at", cids)
    health = _latest_by_client(conn, "plan_health_snapshots", "as_of_date", [c["id"] for c in current])
    leads = {l["client_id"]: l for l in _q(conn, f"SELECT * FROM leads WHERE client_id IN ({_marks(cids)})", cids)} if cids else {}

    # --- KPIs ---
    book_m = sum(c["aum_usd"] for c in current) / 1e6
    sales = _q(conn, f"SELECT * FROM sales_results WHERE rep_id IN ({_marks(rep_ids)}) AND quarter LIKE %s", [*rep_ids, f"{FISCAL_YEAR}%"])
    won_usd = sum(r["actual_usd"] for r in sales)
    risk_of = lambda c: (scores.get(c["id"]) or {}).get("attrition_risk_score") or 0
    flagged = [c for c in current if risk_of(c) >= 60]
    safe_aum = sum(c["aum_usd"] for c in current if risk_of(c) < 60)
    part = [h["participation_rate_pct"] for h in health.values() if h.get("participation_rate_pct") is not None]
    hygiene = [s["crm_completeness_pct"] for c in current if (s := scores.get(c["id"])) and s.get("crm_completeness_pct") is not None]

    # --- Next best actions ---
    nbas = _q(
        conn,
        f"""SELECT n.*, c.name AS client_name FROM next_best_actions n JOIN clients c ON c.id = n.client_id
            WHERE n.rep_id IN ({_marks(rep_ids)})""",
        rep_ids,
    )
    open_nbas = sorted((n for n in nbas if not n["completed_at"]), key=lambda n: (PRIORITY_ORDER.get(n["priority"], 3), n["due_date"] or "9999"))

    # --- Touchpoints (meetings up to the workbook as-of date) ---
    meetings = [m for m in _q(conn, f"SELECT starts_at, touchpoint_type FROM meetings WHERE rep_id IN ({_marks(rep_ids)})", rep_ids) if m["starts_at"][:10] <= as_of.isoformat()]
    week0 = as_of - timedelta(days=as_of.weekday()) - timedelta(weeks=5)
    weekly = []
    for i in range(6):
        start = week0 + timedelta(weeks=i)
        in_week = [m for m in meetings if start.isoformat() <= m["starts_at"][:10] < (start + timedelta(days=7)).isoformat()]
        weekly.append({
            "week": start.strftime("%b %d").replace(" 0", " "),
            "executive": sum(m["touchpoint_type"] == "executive" for m in in_week),
            "consultant": sum(m["touchpoint_type"] == "consultant" for m in in_week),
        })
    month = as_of.strftime("%Y-%m")

    def grouped(key: str) -> list[dict[str, Any]]:
        totals: dict[str, float] = defaultdict(float)
        for c in current:
            totals[c.get(key) or "Direct"] += c["aum_usd"] / 1e9
        return [{"name": k, "aum": round(v, 2)} for k, v in sorted(totals.items(), key=lambda kv: -kv[1])]

    def client_row(c: dict[str, Any]) -> dict[str, Any]:
        s, lead = scores.get(c["id"]) or {}, leads.get(c["id"])
        if c["status"] == "current":
            detail = f"Risk {s.get('attrition_risk_score', '—')} · Propensity {s.get('propensity_score', '—')}"
        else:
            detail = f"Incumbent {c.get('incumbent_provider') or '—'} · AI score {lead['ai_score'] if lead else '—'}"
        return {"id": c["id"], "name": c["name"], "status": "Current" if c["status"] == "current" else "Prospect",
                "aum": round(c["aum_usd"] / 1e6), "participants": c["participants"], "consultant": c["consultant"] or "Direct", "detail": detail}

    # --- Team (leader view) ---
    team_reps = _q(conn, "SELECT * FROM sales_reps ORDER BY full_name")
    team_ids = [r["id"] for r in team_reps]
    forecast = _q(
        conn,
        f"""SELECT quarter, SUM(commit_usd) AS commit_usd, SUM(actual_usd) AS actual_usd FROM sales_results
            WHERE rep_id IN ({_marks(team_ids)}) AND quarter LIKE %s GROUP BY quarter ORDER BY quarter""",
        [*team_ids, f"{FISCAL_YEAR}%"],
    )
    team_clients = _q(
        conn,
        f"""SELECT c.id, c.name, c.aum_usd, r.full_name AS rep FROM clients c JOIN sales_reps r ON r.id = c.rep_id
            WHERE c.status = 'current' AND c.rep_id IN ({_marks(team_ids)})""",
        team_ids,
    )
    team_scores = _latest_by_client(conn, "client_scores", "scored_at", [c["id"] for c in team_clients])
    at_risk = []
    for c in team_clients:
        s = team_scores.get(c["id"]) or {}
        if (s.get("attrition_risk_score") or 0) >= 50:
            drivers = _json_list(s.get("risk_drivers"))
            at_risk.append({"client": c["name"], "rep": c["rep"], "aum": round(c["aum_usd"] / 1e6), "risk": s["attrition_risk_score"], "reason": drivers[0] if drivers else "Elevated risk score"})
    at_risk.sort(key=lambda r: -r["risk"])

    return {
        "rep": {"id": rep["id"], "name": rep["full_name"], "title": rep["title"], "region": rep["region"], "segment": rep["segment"],
                "scope": "individual", "repCount": len(scope_reps)},
        "asOf": as_of.isoformat(),
        "kpis": {
            "bookAumM": round(book_m), "currentPlans": len(current), "prospects": len(prospects),
            "newAumUsdM": round(won_usd / 1e6), "quotaUsdM": round(quota / 1e6), "quotaPct": round(100 * won_usd / quota) if quota else 0,
            "safePct": round(100 * safe_aum / sum(c["aum_usd"] for c in current)) if current else 100,
            "flaggedPlans": [c["name"] for c in flagged],
            "participationPct": round(sum(part) / len(part), 1) if part else 0,
            "hygienePct": round(sum(hygiene) / len(hygiene)) if hygiene else 0,
        },
        "nba": {
            "total": len(nbas), "completed": len(nbas) - len(open_nbas), "openTotal": len(open_nbas),
            "open": [{"id": n["id"], "clientName": n["client_name"], "action": n["action"], "outcome": n["expected_outcome"],
                      "priority": n["priority"], "due": _short(n["due_date"])} for n in open_nbas[:8]],
        },
        "touchpoints": {"thisMonth": sum(m["starts_at"][:7] == month for m in meetings), "weekly": weekly},
        "bookByIndustry": grouped("industry"),
        "bookByConsultant": grouped("consultant"),
        "clients": [client_row(c) for c in current] + [client_row(c) for c in prospects],
        "team": {
            "repCount": len(team_reps),
            "label": f"All regions · {len(team_reps)} rep{'s' if len(team_reps) != 1 else ''}",
            "reps": [_rep_stats(conn, r) for r in team_reps],
            "forecast": [{"q": f["quarter"][-2:], "commit": round(f["commit_usd"] / 1e9, 2), "actual": round(f["actual_usd"] / 1e9, 2)} for f in forecast],
            "atRisk": at_risk[:5],
            "atRiskAumM": sum(r["aum"] for r in at_risk),
        },
    }
