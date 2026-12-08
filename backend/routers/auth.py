from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, Response
import secrets

from lib.auth import COOKIE_NAME, SESSION_DAYS, clean_username, current_user, enrich_user, hash_password, verify_password
from lib.db import db
from lib.helpers import now_utc, today
from models.schemas import LoginIn, MeUpdate, PasswordChange, TodayOut, UserOut

router = APIRouter()


def user_out(u: dict) -> UserOut:
    """u must be an enriched user (see lib.auth.enrich_user)."""
    return UserOut(id=u["id"], username=u["username"], full_name=u["full_name"], role_id=u.get("role_id"),
                   role_name=u["role_name"], is_ketua=u["is_ketua"], perms=u["perms"], active=u["active"])


@router.post("/auth/login", response_model=UserOut)
async def login(body: LoginIn, response: Response):
    user = await db.users.find_one({"username": body.username.strip().lower()}, {"_id": 0})
    if not user or not verify_password(body.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Nama pengguna atau kata sandi salah.")
    if not user.get("active"):
        raise HTTPException(status_code=403, detail="Akun Anda sudah dinonaktifkan. Hubungi Ketua.")
    token = secrets.token_urlsafe(32)
    await db.users.update_one({"id": user["id"]}, {"$set": {"last_login_at": now_utc()}})
    await db.sessions.insert_one({"token": token, "user_id": user["id"], "created_at": now_utc()})
    response.set_cookie(COOKIE_NAME, token, httponly=True, samesite="lax", path="/",
                        max_age=int(timedelta(days=SESSION_DAYS).total_seconds()))
    return user_out(await enrich_user(user))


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


@router.put("/auth/me", response_model=UserOut)
async def update_me(body: MeUpdate, user: dict = Depends(current_user)):
    full_name = body.full_name.strip()
    if not full_name:
        raise HTTPException(status_code=400, detail="Nama lengkap tidak boleh kosong.")
    upd: dict = {"full_name": full_name}
    if body.username is not None and body.username.strip().lower() != user["username"]:
        upd["username"] = await clean_username(body.username, user["id"])
    await db.users.update_one({"id": user["id"]}, {"$set": upd})
    return user_out({**user, **upd})


@router.post("/auth/change-password")
async def change_password(body: PasswordChange, request: Request, user: dict = Depends(current_user)):
    if not verify_password(body.old_password, user["password_hash"]):
        raise HTTPException(status_code=400, detail="Kata sandi lama salah.")
    if body.old_password == body.new_password:
        raise HTTPException(status_code=400, detail="Kata sandi baru harus berbeda dari kata sandi lama.")
    await db.users.update_one({"id": user["id"]}, {"$set": {"password_hash": hash_password(body.new_password)}})
    # Sign out every other device; keep the current session.
    await db.sessions.delete_many({"user_id": user["id"], "token": {"$ne": request.cookies.get(COOKIE_NAME)}})
    return {"ok": True}


@router.get("/today", response_model=TodayOut)
async def get_today():
    return TodayOut(date=today())
