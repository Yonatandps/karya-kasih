"""Kategori, satuan, keterangan barang keluar, dan pengguna."""

import re

from fastapi import APIRouter, Depends, HTTPException

from lib.auth import admin_user, current_user, hash_password
from lib.db import db
from lib.helpers import new_id, now_utc
from models.schemas import OptionCreate, OptionOut, OptionUpdate, UserAdminOut, UserCreate, UserOut, UserUpdate
from routers.auth import user_out

router = APIRouter()

# url segment -> (collection, label used in messages)
OPTION_KINDS = {
    "categories": ("categories", "Kategori"),
    "units": ("units", "Satuan"),
    "reasons": ("reasons", "Keterangan"),
}


def _kind(kind: str) -> tuple[str, str]:
    if kind not in OPTION_KINDS:
        raise HTTPException(status_code=404, detail="Halaman tidak ditemukan.")
    return OPTION_KINDS[kind]


async def _ensure_unique(coll: str, label: str, name: str, exclude_id: str | None = None):
    flt: dict = {"name": {"$regex": f"^{re.escape(name)}$", "$options": "i"}}
    if exclude_id:
        flt["id"] = {"$ne": exclude_id}
    if await db[coll].find_one(flt):
        raise HTTPException(status_code=400, detail=f"{label} \"{name}\" sudah ada.")


@router.get("/options/{kind}", response_model=list[OptionOut])
async def list_options(kind: str, include_inactive: bool = False, _: dict = Depends(current_user)):
    coll, _label = _kind(kind)
    flt = {} if include_inactive else {"active": True}
    docs = await db[coll].find(flt, {"_id": 0}).sort("order", 1).to_list(1000)
    return [OptionOut(**d) for d in docs]


@router.post("/options/{kind}", response_model=OptionOut)
async def create_option(kind: str, body: OptionCreate, _: dict = Depends(admin_user)):
    coll, label = _kind(kind)
    name = body.name.strip()
    await _ensure_unique(coll, label, name)
    count = await db[coll].count_documents({})
    doc = {"id": new_id(), "name": name, "active": True, "order": count, "created_at": now_utc()}
    await db[coll].insert_one(doc)
    return OptionOut(**doc)


@router.put("/options/{kind}/{option_id}", response_model=OptionOut)
async def update_option(kind: str, option_id: str, body: OptionUpdate, _: dict = Depends(admin_user)):
    coll, label = _kind(kind)
    name = body.name.strip()
    await _ensure_unique(coll, label, name, option_id)
    res = await db[coll].update_one({"id": option_id}, {"$set": {"name": name, "active": body.active}})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail=f"{label} tidak ditemukan.")
    doc = await db[coll].find_one({"id": option_id}, {"_id": 0})
    return OptionOut(**doc)


# ---------- Pengguna ----------
async def _record_counts() -> dict[str, int]:
    counts: dict[str, int] = {}
    for coll in ("incoming", "outgoing", "donations"):
        async for row in db[coll].aggregate([{"$group": {"_id": "$created_by", "n": {"$sum": 1}}}]):
            counts[row["_id"]] = counts.get(row["_id"], 0) + row["n"]
    return counts


async def _active_admins(exclude_id: str) -> int:
    return await db.users.count_documents({"role": "admin", "active": True, "id": {"$ne": exclude_id}})


@router.get("/users", response_model=list[UserAdminOut])
async def list_users(_: dict = Depends(admin_user)):
    docs = await db.users.find({}, {"_id": 0}).sort("created_at", 1).to_list(1000)
    counts = await _record_counts()
    return [UserAdminOut(**user_out(d).model_dump(), last_login_at=d.get("last_login_at"),
                         record_count=counts.get(d["id"], 0)) for d in docs]


@router.post("/users", response_model=UserOut)
async def create_user(body: UserCreate, _: dict = Depends(admin_user)):
    username = body.username.strip().lower()
    if not re.fullmatch(r"[a-z0-9._]+", username):
        raise HTTPException(status_code=400, detail="Nama pengguna hanya boleh huruf, angka, titik, atau garis bawah, tanpa spasi.")
    if await db.users.find_one({"username": username}):
        raise HTTPException(status_code=400, detail=f"Nama pengguna \"{username}\" sudah dipakai.")
    doc = {"id": new_id(), "username": username, "full_name": body.full_name.strip(), "role": body.role,
           "active": True, "password_hash": hash_password(body.password), "created_at": now_utc()}
    await db.users.insert_one(doc)
    return user_out(doc)


@router.put("/users/{user_id}", response_model=UserOut)
async def update_user(user_id: str, body: UserUpdate, admin: dict = Depends(admin_user)):
    target = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not target:
        raise HTTPException(status_code=404, detail="Pengguna tidak ditemukan.")
    if user_id == admin["id"] and (not body.active or body.role != "admin"):
        raise HTTPException(status_code=400, detail="Anda tidak dapat menonaktifkan atau menurunkan hak akses akun Anda sendiri.")
    if target["role"] == "admin" and (not body.active or body.role != "admin") and await _active_admins(user_id) == 0:
        raise HTTPException(status_code=400, detail="Harus ada minimal satu Admin yang aktif.")
    upd: dict = {"full_name": body.full_name.strip(), "role": body.role, "active": body.active}
    if body.password:
        if len(body.password) < 4:
            raise HTTPException(status_code=400, detail="Kata sandi minimal 4 karakter.")
        upd["password_hash"] = hash_password(body.password)
    await db.users.update_one({"id": user_id}, {"$set": upd})
    if not body.active:
        await db.sessions.delete_many({"user_id": user_id})
    return user_out({**target, **upd})


@router.delete("/users/{user_id}")
async def delete_user(user_id: str, admin: dict = Depends(admin_user)):
    target = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not target:
        raise HTTPException(status_code=404, detail="Pengguna tidak ditemukan.")
    if user_id == admin["id"]:
        raise HTTPException(status_code=400, detail="Anda tidak dapat menghapus akun Anda sendiri.")
    if target["role"] == "admin" and await _active_admins(user_id) == 0:
        raise HTTPException(status_code=400, detail="Harus ada minimal satu Admin yang aktif.")
    # Records keep created_by_name, so history still shows who recorded them.
    await db.users.delete_one({"id": user_id})
    await db.sessions.delete_many({"user_id": user_id})
    return {"ok": True}
