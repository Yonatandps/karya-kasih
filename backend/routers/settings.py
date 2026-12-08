"""Pilihan (kategori, satuan, keterangan, kategori inventaris, jenis ruangan), pengguna, dan peran."""

import re

from fastapi import APIRouter, Depends, HTTPException

from lib.auth import MODULES, clean_perms, clean_username, current_user, enrich_user, ensure_level, hash_password, ketua_user
from lib.db import db
from lib.helpers import new_id, now_utc
from models.schemas import (OptionCreate, OptionOut, OptionUpdate, RoleIn, RoleOut, UserAdminOut, UserCreate,
                            UserOut, UserUpdate)
from routers.auth import user_out

router = APIRouter()

# url segment -> (collection, label used in messages, module that manages it at level 3)
OPTION_KINDS = {
    "categories": ("categories", "Kategori", "barang"),
    "units": ("units", "Satuan", "barang"),
    "reasons": ("reasons", "Keterangan", "barang"),
    "inv_categories": ("inv_categories", "Kategori Inventaris", "inventaris"),
    "room_categories": ("room_categories", "Jenis Ruangan", "inventaris"),
}


def _kind(kind: str) -> tuple[str, str, str]:
    if kind not in OPTION_KINDS:
        raise HTTPException(status_code=404, detail="Halaman tidak ditemukan.")
    return OPTION_KINDS[kind]


async def _ensure_unique(coll: str, label: str, name: str, exclude_id: str | None = None, field: str = "name"):
    flt: dict = {field: {"$regex": f"^{re.escape(name)}$", "$options": "i"}}
    if exclude_id:
        flt["id"] = {"$ne": exclude_id}
    if await db[coll].find_one(flt):
        raise HTTPException(status_code=400, detail=f"{label} \"{name}\" sudah ada.")


@router.get("/options/{kind}", response_model=list[OptionOut])
async def list_options(kind: str, include_inactive: bool = False, _: dict = Depends(current_user)):
    coll, _label, _m = _kind(kind)
    flt = {} if include_inactive else {"active": True}
    docs = await db[coll].find(flt, {"_id": 0}).sort("order", 1).to_list(1000)
    return [OptionOut(**d) for d in docs]


@router.post("/options/{kind}", response_model=OptionOut)
async def create_option(kind: str, body: OptionCreate, user: dict = Depends(current_user)):
    coll, label, module = _kind(kind)
    ensure_level(user, module, 3)
    name = body.name.strip()
    await _ensure_unique(coll, label, name)
    count = await db[coll].count_documents({})
    doc = {"id": new_id(), "name": name, "active": True, "order": count, "created_at": now_utc()}
    await db[coll].insert_one(doc)
    return OptionOut(**doc)


@router.put("/options/{kind}/{option_id}", response_model=OptionOut)
async def update_option(kind: str, option_id: str, body: OptionUpdate, user: dict = Depends(current_user)):
    coll, label, module = _kind(kind)
    ensure_level(user, module, 3)
    name = body.name.strip()
    await _ensure_unique(coll, label, name, option_id)
    res = await db[coll].update_one({"id": option_id}, {"$set": {"name": name, "active": body.active}})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail=f"{label} tidak ditemukan.")
    doc = await db[coll].find_one({"id": option_id}, {"_id": 0})
    return OptionOut(**doc)


# ---------- Peran (khusus Ketua) ----------
async def _role_or_404(role_id: str) -> dict:
    role = await db.roles.find_one({"id": role_id}, {"_id": 0})
    if not role:
        raise HTTPException(status_code=404, detail="Peran tidak ditemukan.")
    return role


def _role_out(r: dict, user_count: int) -> RoleOut:
    perms = dict(MODULES) if r.get("is_ketua") else clean_perms(r.get("perms", {}))
    return RoleOut(id=r["id"], name=r["name"], is_ketua=bool(r.get("is_ketua")), perms=perms, user_count=user_count)


@router.get("/roles", response_model=list[RoleOut])
async def list_roles(_: dict = Depends(ketua_user)):
    roles = await db.roles.find({}, {"_id": 0}).sort("created_at", 1).to_list(200)
    return [_role_out(r, await db.users.count_documents({"role_id": r["id"]})) for r in roles]


@router.post("/roles", response_model=RoleOut)
async def create_role(body: RoleIn, _: dict = Depends(ketua_user)):
    name = body.name.strip()
    await _ensure_unique("roles", "Peran", name)
    doc = {"id": new_id(), "name": name, "is_ketua": False, "perms": clean_perms(body.perms), "created_at": now_utc()}
    await db.roles.insert_one(dict(doc))
    return _role_out(doc, 0)


@router.put("/roles/{role_id}", response_model=RoleOut)
async def update_role(role_id: str, body: RoleIn, _: dict = Depends(ketua_user)):
    role = await _role_or_404(role_id)
    name = body.name.strip()
    await _ensure_unique("roles", "Peran", name, role_id)
    upd: dict = {"name": name}
    if not role.get("is_ketua"):  # Ketua always keeps full access
        upd["perms"] = clean_perms(body.perms)
    await db.roles.update_one({"id": role_id}, {"$set": upd})
    return _role_out({**role, **upd}, await db.users.count_documents({"role_id": role_id}))


@router.delete("/roles/{role_id}")
async def delete_role(role_id: str, _: dict = Depends(ketua_user)):
    role = await _role_or_404(role_id)
    if role.get("is_ketua"):
        raise HTTPException(status_code=400, detail="Peran Ketua tidak bisa dihapus.")
    if await db.users.count_documents({"role_id": role_id}):
        raise HTTPException(status_code=400, detail="Peran ini masih dipakai oleh akun. Pindahkan akun tersebut ke peran lain dulu.")
    await db.roles.delete_one({"id": role_id})
    return {"ok": True}


# ---------- Pengguna (khusus Ketua) ----------
async def _record_counts() -> dict[str, int]:
    counts: dict[str, int] = {}
    for coll in ("incoming", "outgoing", "donations"):
        async for row in db[coll].aggregate([{"$group": {"_id": "$created_by", "n": {"$sum": 1}}}]):
            counts[row["_id"]] = counts.get(row["_id"], 0) + row["n"]
    return counts


async def _ketua_role_id() -> str:
    role = await db.roles.find_one({"is_ketua": True}, {"_id": 0, "id": 1})
    return role["id"] if role else ""


async def _other_active_ketua(exclude_id: str) -> int:
    return await db.users.count_documents({"role_id": await _ketua_role_id(), "active": True, "id": {"$ne": exclude_id}})


@router.get("/users", response_model=list[UserAdminOut])
async def list_users(_: dict = Depends(ketua_user)):
    docs = await db.users.find({}, {"_id": 0}).sort("created_at", 1).to_list(1000)
    counts = await _record_counts()
    out = []
    for d in docs:
        e = await enrich_user(d)
        out.append(UserAdminOut(**user_out(e).model_dump(), last_login_at=d.get("last_login_at"),
                                record_count=counts.get(d["id"], 0)))
    return out


@router.post("/users", response_model=UserOut)
async def create_user(body: UserCreate, _: dict = Depends(ketua_user)):
    username = await clean_username(body.username)
    await _role_or_404(body.role_id)
    doc = {"id": new_id(), "username": username, "full_name": body.full_name.strip(), "role_id": body.role_id,
           "active": True, "password_hash": hash_password(body.password), "created_at": now_utc()}
    await db.users.insert_one(dict(doc))
    return user_out(await enrich_user(doc))


@router.put("/users/{user_id}", response_model=UserOut)
async def update_user(user_id: str, body: UserUpdate, ketua: dict = Depends(ketua_user)):
    target = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not target:
        raise HTTPException(status_code=404, detail="Pengguna tidak ditemukan.")
    if body.role_id:
        await _role_or_404(body.role_id)
    ketua_id = await _ketua_role_id()
    loses_ketua = target.get("role_id") == ketua_id and (not body.active or body.role_id != ketua_id)
    if loses_ketua and user_id == ketua["id"]:
        raise HTTPException(status_code=400, detail="Anda tidak dapat menonaktifkan atau mengganti peran akun Anda sendiri.")
    if loses_ketua and await _other_active_ketua(user_id) == 0:
        raise HTTPException(status_code=400, detail="Harus ada minimal satu Ketua yang aktif.")
    if body.active and not body.role_id:
        raise HTTPException(status_code=400, detail="Mohon pilih peran sebelum mengaktifkan akun ini.")
    upd: dict = {"full_name": body.full_name.strip(), "role_id": body.role_id, "active": body.active}
    if body.username is not None and body.username.strip().lower() != target["username"]:
        upd["username"] = await clean_username(body.username, user_id)
    if body.password:
        if len(body.password) < 4:
            raise HTTPException(status_code=400, detail="Kata sandi minimal 4 karakter.")
        upd["password_hash"] = hash_password(body.password)
    await db.users.update_one({"id": user_id}, {"$set": upd})
    if not body.active:
        await db.sessions.delete_many({"user_id": user_id})
    return user_out(await enrich_user({**target, **upd}))


@router.delete("/users/{user_id}")
async def delete_user(user_id: str, ketua: dict = Depends(ketua_user)):
    target = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not target:
        raise HTTPException(status_code=404, detail="Pengguna tidak ditemukan.")
    if user_id == ketua["id"]:
        raise HTTPException(status_code=400, detail="Anda tidak dapat menghapus akun Anda sendiri.")
    if target.get("role_id") == await _ketua_role_id() and await _other_active_ketua(user_id) == 0:
        raise HTTPException(status_code=400, detail="Harus ada minimal satu Ketua yang aktif.")
    # Records keep created_by_name, so history still shows who recorded them.
    await db.users.delete_one({"id": user_id})
    await db.sessions.delete_many({"user_id": user_id})
    return {"ok": True}
