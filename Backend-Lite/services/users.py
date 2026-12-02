"""Static demo logins, each mapped to a person's exact `full_name` in the workbook's sales_reps sheet.

The profile (title, region, manager, ...) always comes from the database, never from this file.
"""
from __future__ import annotations

import hmac
from db.vanguard_db import Connection
from typing import Any

# user_id -> (password, full_name as written in the Sales Reps sheet)
USERS: dict[str, tuple[str, str]] = {
    "mbell": ("Vanguard@1", "Marcus Bell"),
    "tgrant": ("Vanguard@2", "Tyler Grant"),
    "owhitaker": ("Vanguard@3", "Owen Whitaker"),
    "jellis": ("Vanguard@4", "Jordan Ellis"),
    "vlangford": ("Vanguard@5", "Victoria Langford"),
    "dokafor": ("Vanguard@6", "Danielle Okafor"),
    "ghutchins": ("Vanguard@7", "Greg Hutchins"),
    "praman": ("Vanguard@8", "Priya Raman"),
    "kmoreno": ("Vanguard@9", "Kayla Moreno"),
    "ebrooks": ("Vanguard@10", "Ethan Brooks"),
    "scho": ("Vanguard@11", "Samantha Cho"),
    "navery": ("Vanguard@12", "Nicole Avery"),
    "bshaw": ("Vanguard@13", "Brandon Shaw"),
    "aferreira": ("Vanguard@14", "Alicia Ferreira"),
    "rkim": ("Vanguard@15", "Rachel Kim"),
    "dlawson": ("Vanguard@16", "Derek Lawson"),
    "mpatel": ("Vanguard@17", "Morgan Patel"),
}


def find_rep(conn: Connection, full_name: str) -> dict[str, Any] | None:
    r = conn.execute(
        """SELECT s.*, (SELECT COUNT(*) FROM sales_reps x WHERE x.manager_id = s.id) AS report_count,
                  m.full_name AS manager_name
           FROM sales_reps s LEFT JOIN sales_reps m ON m.id = s.manager_id
           WHERE lower(s.full_name) = lower(%s)""",
        (full_name.strip(),),
    ).fetchone()
    return dict(r) if r else None


def profile(rep: dict[str, Any], user_id: str) -> dict[str, Any]:
    first, *rest = rep["full_name"].split()
    return {
        "id": rep["id"],
        "userId": user_id,
        "name": rep["full_name"],
        "firstName": first,
        "initials": (first[:1] + (rest[-1][:1] if rest else "")).upper(),
        "title": rep["title"],
        "region": rep["region"],
        "segment": rep["segment"],
        "isManager": rep["report_count"] > 0,
        "managerName": rep["manager_name"],
    }


def authenticate(conn: Connection, user_id: str, password: str) -> dict[str, Any] | None:
    password_expected, full_name = USERS.get(user_id.strip().lower(), ("\0", ""))
    # Always run the comparison so unknown IDs cost the same as wrong passwords.
    ok = hmac.compare_digest(password_expected.encode(), password.encode())
    rep = find_rep(conn, full_name) if ok and full_name else None
    return profile(rep, user_id.strip().lower()) if rep else None
