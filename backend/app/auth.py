import os
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Tuple, Optional

from passlib.context import CryptContext
from pydantic import BaseModel, EmailStr
import jwt
from jwt import DecodeError, ExpiredSignatureError
from sqlalchemy.orm import Session
from sqlalchemy import text

# Password hashing
pwd_context = CryptContext(schemes=["pbkdf2_sha256"], deprecated="auto")

# JWT configuration
SECRET_KEY = os.getenv("SECRET_KEY", "your-secret-key-change-this-in-production")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 30

class UserCreate(BaseModel):
    email: EmailStr
    password: str


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    email: str
    user_id: str
    main_session_id: str


class UserResponse(BaseModel):
    email: str
    status: str
    role: str
    user_id: str
    main_session_id: Optional[str]


def hash_password(password: str) -> str:
    """Hash password using bcrypt"""
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify password against hash"""
    return pwd_context.verify(plain_password, hashed_password)


def create_access_token(user_id: str, email: str, expires_delta: timedelta | None = None) -> str:
    """Create JWT access token"""
    to_encode = {"sub": user_id, "email": email}
    if expires_delta:
        expire = datetime.now(timezone.utc) + expires_delta
    else:
        expire = datetime.now(timezone.utc) + timedelta(minutes=15)
    
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt


def verify_token(token: str) -> str | None:
    """Verify JWT token and return user_id (UUID)"""
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: str = payload.get("sub")
        if user_id is None:
            return None
        return user_id
    except ExpiredSignatureError:
        return None
    except DecodeError:
        return None


def register_user(db: Session, email: str, password: str) -> Tuple[bool, str, Optional[str]]:
    """Register a new user"""
    # Check if user already exists
    query = text("SELECT id FROM users WHERE email = :email")
    result = db.execute(query, {"email": email}).fetchone()
    if result:
        return False, "User already exists", None
    
    user_id = str(uuid.uuid4())
    main_session_id = str(uuid.uuid4())
    expiry = datetime.now(timezone.utc) + timedelta(days=30)
    
    insert_query = text("""
        INSERT INTO users (id, email, hashed_password, status, role, main_session_id, session_expiry, created_at, last_login)
        VALUES (:id, :email, :hashed_password, 'active', 'user', :session_id, :expiry, NOW(), NOW())
    """)
    
    db.execute(insert_query, {
        "id": user_id,
        "email": email,
        "hashed_password": hash_password(password),
        "session_id": main_session_id,
        "expiry": expiry
    })
    db.commit()
    
    return True, "User registered successfully", main_session_id, user_id


def authenticate_user(db: Session, email: str, password: str) -> Tuple[bool, str, Optional[str], Optional[str]]:
    """Authenticate user and manage 30-day main session logic"""
    query = text("SELECT hashed_password, main_session_id, session_expiry, id FROM users WHERE email = :email")
    user = db.execute(query, {"email": email}).fetchone()
    
    if not user:
        return False, "User not found", None, None
    
    if not verify_password(password, user[0]):
        return False, "Invalid password", None, None

    main_session_id = user[1]
    expiry = user[2]
    user_id = user[3]
    now = datetime.now(timezone.utc)

    # 30-day carry logic: If expired or missing, generate a new one
    if main_session_id is None or expiry is None or expiry.replace(tzinfo=timezone.utc) < now:
        main_session_id = str(uuid.uuid4())
        expiry = now + timedelta(days=30)
        print(f"Refreshing main session for {email}")
    
    # Update last login and session state
    update_query = text("""
        UPDATE users 
        SET last_login = NOW(), 
            main_session_id = :session_id, 
            session_expiry = :expiry 
        WHERE email = :email
    """)
    db.execute(update_query, {
        "session_id": main_session_id,
        "expiry": expiry,
        "email": email
    })
    db.commit()
    
    return True, "Authentication successful", str(main_session_id), str(user_id)

def get_user_session_info(db: Session, email: str) -> Optional[dict]:
    """Retrieve session metadata for a validated email"""
    query = text("SELECT email, status, role, main_session_id, session_expiry, id FROM users WHERE email = :email")
    row = db.execute(query, {"email": email}).fetchone()
    if row:
        email_val, status, role, main_session_id, expiry, user_id = row
        
        # If session info is missing for a valid user, initialize it
        if not main_session_id:
            main_session_id = str(uuid.uuid4())
            expiry = datetime.now(timezone.utc) + timedelta(days=30)
            update_query = text("UPDATE users SET main_session_id = :sid, session_expiry = :exp WHERE email = :email")
            db.execute(update_query, {"sid": main_session_id, "exp": expiry, "email": email_val})
            db.commit()

        return {
            "email": email_val,
            "status": status,
            "role": role,
            "user_id": str(user_id),
            "main_session_id": str(main_session_id)
        }
    return None

def create_demo_user(db: Session):
    """Ensure demo user exists in DB"""
    # Logic can be triggered from a setup script or main.py startup
    register_user(db, "test@plannavigator.app", "Test1234!")
    register_user(db, "demo@example.com", "Demo1234!")