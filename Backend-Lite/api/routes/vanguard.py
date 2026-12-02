"""Vanguard mock-data endpoints (PostgreSQL, loaded from `Project Echo Mock Data_v2.xlsx`).

  * /api/tables, /api/clients ...  raw rows straight from the database.
  * /api/vanguard/...              rows mapped onto the TypeScript shapes in
                                   src/lib/vanguard-data.ts (Client, Nba, CrmCard, PlanHealth).
"""
from db.vanguard_db import Connection
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query

from db.vanguard_db import column_names, get_db, one, rows, table_names
from services.vanguard_mappers import (
    build_client,
    build_crm_cards,
    build_nbas,
    build_plan_health,
    mapped_clients,
    resolve,
)

router = APIRouter(prefix="/api")


# ---------- raw data ----------

@router.get("/tables")
def list_tables(conn: Connection = Depends(get_db)):
    return [{"table": t, "rows": conn.execute(f'SELECT COUNT(*) AS count FROM "{t}"').fetchone()["count"]} for t in table_names(conn)]


@router.get("/tables/{table}")
def get_table(table: str, client_id: str | None = None, limit: int = Query(500, ge=1, le=5000), offset: int = Query(0, ge=0),
              conn: Connection = Depends(get_db)):
    if table not in table_names(conn):
        raise HTTPException(404, f"Unknown table '{table}'")
    cols = column_names(conn, table)
    where, params = "", []
    if client_id:
        if "client_id" not in cols:
            raise HTTPException(400, f"Table '{table}' has no client_id column")
        where, params = "WHERE client_id = %s", [resolve(conn, client_id)[0]]
    return rows(conn, f'SELECT * FROM "{table}" {where} LIMIT %s OFFSET %s', (*params, limit, offset))


@router.get("/clients")
def list_clients(status: str | None = Query(None, pattern="^(current|prospect)$"), conn: Connection = Depends(get_db)):
    sql = """SELECT c.*, k.firm_name AS consultant, r.full_name AS rep, m.frontend_id
             FROM clients c LEFT JOIN consultants k ON k.id = c.consultant_id
             LEFT JOIN sales_reps r ON r.id = c.rep_id LEFT JOIN client_map m ON m.client_id = c.id"""
    return rows(conn, sql + (" WHERE c.status = %s" if status else "") + " ORDER BY c.name", (status,) if status else ())


@router.get("/clients/{client_id}")
def get_client_raw(client_id: str, conn: Connection = Depends(get_db)):
    """Raw client row plus every related record, keyed by table name."""
    uuid, _ = resolve(conn, client_id)
    out: dict[str, Any] = {"client": one(conn, "SELECT * FROM clients WHERE id = %s", (uuid,))}
    for t in ("plan_health_snapshots", "client_scores", "signals", "next_best_actions", "crm_update_suggestions", "meetings", "leads", "rfps"):
        out[t] = rows(conn, f'SELECT * FROM "{t}" WHERE client_id = %s', (uuid,))
    meeting_ids = [m["id"] for m in out["meetings"]]
    marks = ",".join(["%s"] * len(meeting_ids))
    out["meeting_attendees"] = rows(conn, f"SELECT * FROM meeting_attendees WHERE meeting_id IN ({marks})", tuple(meeting_ids)) if meeting_ids else []
    out["action_items"] = rows(conn, f"SELECT * FROM action_items WHERE meeting_id IN ({marks})", tuple(meeting_ids)) if meeting_ids else []
    return out


# ---------- vanguard-data.ts shaped ----------

@router.get("/vanguard/client-map")
def client_map(conn: Connection = Depends(get_db)):
    return rows(conn, "SELECT m.frontend_id, m.client_id, c.name FROM client_map m JOIN clients c ON c.id = m.client_id ORDER BY m.frontend_id")


@router.get("/vanguard/clients")
def vg_clients(conn: Connection = Depends(get_db)):
    return [build_client(conn, uuid, fid) for uuid, fid in mapped_clients(conn)]


@router.get("/vanguard/clients/{client_id}")
def vg_client(client_id: str, conn: Connection = Depends(get_db)):
    return build_client(conn, *resolve(conn, client_id))


@router.get("/vanguard/clients/{client_id}/plan-health")
def vg_plan_health(client_id: str, conn: Connection = Depends(get_db)):
    return build_plan_health(conn, resolve(conn, client_id)[0])


@router.get("/vanguard/clients/{client_id}/nbas")
def vg_nbas(client_id: str, conn: Connection = Depends(get_db)):
    return build_nbas(conn, *resolve(conn, client_id))


@router.get("/vanguard/clients/{client_id}/crm-cards")
def vg_crm_cards(client_id: str, conn: Connection = Depends(get_db)):
    return build_crm_cards(conn, *resolve(conn, client_id))


@router.get("/vanguard/bootstrap")
def vg_bootstrap(conn: Connection = Depends(get_db)):
    """Everything the hub store needs for the mapped clients, in one request."""
    mapped = mapped_clients(conn)
    return {
        "clients": [build_client(conn, u, f) for u, f in mapped],
        "planHealth": {f: build_plan_health(conn, u) for u, f in mapped},
        "nbas": [n for u, f in mapped for n in build_nbas(conn, u, f)],
        "crmCards": [k for u, f in mapped for k in build_crm_cards(conn, u, f)],
        "generatedAt": datetime.now(timezone.utc).isoformat(),
    }
