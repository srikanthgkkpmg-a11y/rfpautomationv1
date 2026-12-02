"""Territory Scorecard payload for a sales rep, computed from the workbook tables."""
from db.vanguard_db import Connection

from fastapi import APIRouter, Depends, HTTPException, Query

from db.vanguard_db import AS_OF, get_db
from services import users
from services.scorecard import build_scorecard

router = APIRouter(prefix="/api/vanguard")


@router.get("/scorecard")
def scorecard(rep: str = Query(..., description="Rep full_name exactly as in the Sales Reps sheet"), conn: Connection = Depends(get_db)):
    row = users.find_rep(conn, rep)
    if not row:
        raise HTTPException(404, f"No sales rep named '{rep}'")
    return build_scorecard(conn, row, AS_OF)
