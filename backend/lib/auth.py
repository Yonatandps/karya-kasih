"""Username + password auth backed by server-side sessions in Mongo (httpOnly cookie)."""

import hashlib
import secrets

from fastapi import Depends, HTTPException, Request

from lib.db import db

COOKIE_NAME = "kk_session"
SESSION_DAYS = 14


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 200_000).hex()
    return f"{salt}${digest}"


def verify_password(password: str, stored: str) -> bool:
    try:
        salt, digest = stored.split("$", 1)
    except ValueError:
        return False
    check = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 200_000).hex()
    return secrets.compare_digest(check, digest)


async def current_user(request: Request) -> dict:
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        raise HTTPException(status_code=401, detail="Silakan masuk terlebih dahulu.")
    session = await db.sessions.find_one({"token": token})
    if not session:
        raise HTTPException(status_code=401, detail="Silakan masuk terlebih dahulu.")
    user = await db.users.find_one({"id": session["user_id"]}, {"_id": 0})
    if not user or not user.get("active", False):
        raise HTTPException(status_code=401, detail="Akun Anda tidak aktif. Hubungi Admin.")
    return user


async def admin_user(user: dict = Depends(current_user)) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Maaf, hanya Admin yang dapat melakukan ini.")
    return user
