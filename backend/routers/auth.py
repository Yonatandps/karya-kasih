from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, Response
import secrets

from lib.auth import COOKIE_NAME, SESSION_DAYS, current_user, verify_password
from lib.db import db
from lib.helpers import now_utc, today
from models.schemas import LoginIn, TodayOut, UserOut

router = APIRouter()


def user_out(u: dict) -> UserOut:
    return UserOut(id=u["id"], username=u["username"], full_name=u["full_name"], role=u["role"], active=u["active"])


@router.post("/auth/login", response_model=UserOut)
async def login(body: LoginIn, response: Response):
    user = await db.users.find_one({"username": body.username.strip().lower()}, {"_id": 0})
    if not user or not verify_password(body.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Nama pengguna atau kata sandi salah.")
    if not user.get("active"):
        raise HTTPException(status_code=403, detail="Akun Anda sudah dinonaktifkan. Hubungi Admin.")
    token = secrets.token_urlsafe(32)
    await db.sessions.insert_one({"token": token, "user_id": user["id"], "created_at": now_utc()})
    response.set_cookie(COOKIE_NAME, token, httponly=True, samesite="lax", path="/",
                        max_age=int(timedelta(days=SESSION_DAYS).total_seconds()))
    return user_out(user)


@router.post("/auth/logout")
async def logout(request: Request, response: Response):
    token = request.cookies.get(COOKIE_NAME)
    if token:
        await db.sessions.delete_one({"token": token})
    response.delete_cookie(COOKIE_NAME, path="/")
    return {"ok": True}


@router.get("/auth/me", response_model=UserOut)
async def me(user: dict = Depends(current_user)):
    return user_out(user)


@router.get("/today", response_model=TodayOut)
async def get_today():
    return TodayOut(date=today())
