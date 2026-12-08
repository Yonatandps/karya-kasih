"""Username + password auth backed by server-side sessions in Mongo (httpOnly cookie).

Authorization is role-based: every user has a role_id; a role holds a per-module access level
(0 = tidak ada, 1 = lihat, 2 = boleh mengisi, 3 = boleh ubah & hapus). The Ketua role always has
full access and is the only one that may manage users and roles. Permissions are re-read from
the roles collection on every request, so changes apply immediately.
"""

import hashlib
import re
import secrets

from fastapi import Depends, HTTPException, Request

from lib.db import db

COOKIE_NAME = "kk_session"
SESSION_DAYS = 14

# module -> highest meaningful level
MODULES: dict[str, int] = {
    "barang": 3, "sumbangan": 3, "inventaris": 3, "oma": 3, "pengurus": 3, "karyawan": 3, "laporan": 1,
}
MODULE_LABEL = {
    "barang": "Barang & Stok", "sumbangan": "Sumbangan", "inventaris": "Inventaris Panti",
    "oma": "Data Oma", "pengurus": "Data Pengurus", "karyawan": "Data Karyawan", "laporan": "Laporan",
}
LEVEL_ACTION = {1: "melihat", 2: "mengisi data di", 3: "mengubah atau menghapus data di"}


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


def clean_perms(raw: dict) -> dict[str, int]:
    out: dict[str, int] = {}
    for m, mx in MODULES.items():
        try:
            v = int(raw.get(m, 0))
        except (TypeError, ValueError):
            v = 0
        out[m] = max(0, min(v, mx))
    return out


async def enrich_user(user: dict) -> dict:
    """Attach role_name / is_ketua / effective perms from the roles collection (source of truth)."""
    role = await db.roles.find_one({"id": user.get("role_id")}, {"_id": 0}) if user.get("role_id") else None
    is_ketua = bool(role and role.get("is_ketua"))
    if is_ketua:
        perms = dict(MODULES)
    elif role:
        perms = clean_perms(role.get("perms", {}))
    else:
        perms = {m: 0 for m in MODULES}
    return {**user, "role_name": role["name"] if role else "Belum ada peran", "is_ketua": is_ketua, "perms": perms}


async def current_user(request: Request) -> dict:
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        raise HTTPException(status_code=401, detail="Silakan masuk terlebih dahulu.")
    session = await db.sessions.find_one({"token": token})
    if not session:
        raise HTTPException(status_code=401, detail="Silakan masuk terlebih dahulu.")
    user = await db.users.find_one({"id": session["user_id"]}, {"_id": 0})
    if not user or not user.get("active", False):
        raise HTTPException(status_code=401, detail="Akun Anda tidak aktif. Hubungi Ketua.")
    return await enrich_user(user)


def level(user: dict, module: str) -> int:
    return int(user.get("perms", {}).get(module, 0))


def ensure_level(user: dict, module: str, lvl: int) -> None:
    if level(user, module) < lvl:
        raise HTTPException(
            status_code=403,
            detail=f"Maaf, Anda tidak memiliki akses untuk {LEVEL_ACTION.get(lvl, 'membuka')} menu {MODULE_LABEL.get(module, module)}.",
        )


def require(module: str, lvl: int):
    async def dep(user: dict = Depends(current_user)) -> dict:
        ensure_level(user, module, lvl)
        return user
    return dep


async def ketua_user(user: dict = Depends(current_user)) -> dict:
    if not user.get("is_ketua"):
        raise HTTPException(status_code=403, detail="Maaf, hanya Ketua yang dapat melakukan ini.")
    return user


async def clean_username(raw: str, exclude_id: str | None = None) -> str:
    """Lowercase + validate a username and make sure no other account uses it."""
    username = raw.strip().lower()
    if len(username) < 3:
        raise HTTPException(status_code=400, detail="Nama pengguna minimal 3 huruf.")
    if not re.fullmatch(r"[a-z0-9._]+", username):
        raise HTTPException(status_code=400, detail="Nama pengguna hanya boleh huruf, angka, titik, atau garis bawah, tanpa spasi.")
    flt: dict = {"username": username}
    if exclude_id:
        flt["id"] = {"$ne": exclude_id}
    if await db.users.find_one(flt):
        raise HTTPException(status_code=400, detail=f"Nama pengguna \"{username}\" sudah dipakai.")
    return username
