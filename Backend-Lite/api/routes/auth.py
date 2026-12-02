"""Sign-in for the sales hub: static user ID / password -> the matching row of the sales_reps sheet."""
from db.vanguard_db import Connection

from fastapi import APIRouter, Depends, HTTPException

from api.models.auth import LoginRequest
from db.vanguard_db import get_db
from services import users

router = APIRouter(prefix="/api/auth")


@router.post("/login")
def login(body: LoginRequest, conn: Connection = Depends(get_db)):
    profile = users.authenticate(conn, body.userId, body.password)
    if not profile:
        raise HTTPException(401, "Invalid user ID or password.")
    return profile
