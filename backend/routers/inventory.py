"""Inventaris Panti: ruangan dan barang inventaris di dalamnya."""

import re
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException

from lib.auth import require
from lib.db import db
from lib.fields import clean_values, field_defs
from lib.helpers import aware, new_id, now_utc, option_map
from models.schemas import InventoryIn, InventoryOut, RoomIn, RoomOut

router = APIRouter()


async def _room_or_404(room_id: str) -> dict:
    room = await db.rooms.find_one({"id": room_id}, {"_id": 0})
    if not room:
        raise HTTPException(status_code=404, detail="Ruangan tidak ditemukan.")
    return room


async def _room_out(r: dict, cats: dict) -> RoomOut:
    agg = await db.inventory.aggregate([{"$match": {"room_id": r["id"]}},
                                        {"$group": {"_id": None, "n": {"$sum": 1}, "q": {"$sum": "$quantity"}}}]).to_list(1)
    return RoomOut(id=r["id"], name=r["name"], category_id=r.get("category_id", ""),
                   category_name=cats.get(r.get("category_id", ""), "-"), note=r.get("note", ""), active=r["active"],
                   item_count=agg[0]["n"] if agg else 0, total_quantity=int(agg[0]["q"]) if agg else 0)


async def _check_room_input(body: RoomIn, exclude_id: str | None = None) -> dict:
    name = body.name.strip()
    flt: dict = {"name": {"$regex": f"^{re.escape(name)}$", "$options": "i"}}
    if exclude_id:
        flt["id"] = {"$ne": exclude_id}
    if await db.rooms.find_one(flt):
        raise HTTPException(status_code=400, detail=f"Ruangan \"{name}\" sudah ada.")
    if body.category_id and not await db.room_categories.find_one({"id": body.category_id}):
        raise HTTPException(status_code=400, detail="Jenis ruangan tidak ditemukan.")
    return {"name": name, "category_id": body.category_id, "note": body.note.strip(), "active": body.active}


@router.get("/rooms", response_model=list[RoomOut])
async def list_rooms(include_inactive: bool = False, _: dict = Depends(require("inventaris", 1))):
    cats = await option_map("room_categories")
    rooms = await db.rooms.find({} if include_inactive else {"active": True}, {"_id": 0}).sort("created_at", 1).to_list(500)
    return [await _room_out(r, cats) for r in rooms]


@router.post("/rooms", response_model=RoomOut)
async def create_room(body: RoomIn, _: dict = Depends(require("inventaris", 3))):
    doc = {"id": new_id(), **await _check_room_input(body), "created_at": now_utc()}
    await db.rooms.insert_one(dict(doc))
    return await _room_out(doc, await option_map("room_categories"))


@router.put("/rooms/{room_id}", response_model=RoomOut)
async def update_room(room_id: str, body: RoomIn, _: dict = Depends(require("inventaris", 3))):
    room = await _room_or_404(room_id)
    upd = await _check_room_input(body, room_id)
    await db.rooms.update_one({"id": room_id}, {"$set": upd})
    return await _room_out({**room, **upd}, await option_map("room_categories"))


@router.delete("/rooms/{room_id}")
async def delete_room(room_id: str, _: dict = Depends(require("inventaris", 3))):
    await _room_or_404(room_id)
    if await db.inventory.count_documents({"room_id": room_id}):
        raise HTTPException(status_code=400, detail="Ruangan ini masih berisi barang. Pindahkan atau hapus barangnya dulu, atau nonaktifkan ruangan.")
    await db.rooms.delete_one({"id": room_id})
    return {"ok": True}


def _inv_out(d: dict, rooms: dict, cats: dict) -> InventoryOut:
    return InventoryOut(id=d["id"], room_id=d["room_id"], room_name=rooms.get(d["room_id"], "-"),
                        category_id=d["category_id"], category_name=cats.get(d["category_id"], "-"),
                        quantity=d["quantity"], values=d.get("values", {}), created_by_name=d["created_by_name"],
                        updated_at=aware(d.get("updated_at", d["created_at"])))


async def _check_inv_input(body: InventoryIn) -> dict:
    await _room_or_404(body.room_id)
    if not await db.inv_categories.find_one({"id": body.category_id}):
        raise HTTPException(status_code=400, detail="Kategori inventaris tidak ditemukan. Mohon pilih kembali.")
    return {"room_id": body.room_id, "category_id": body.category_id, "quantity": body.quantity,
            "values": await clean_values("inventaris", body.values)}


@router.get("/inventory", response_model=list[InventoryOut])
async def list_inventory(room_id: Optional[str] = None, category_id: Optional[str] = None, q: Optional[str] = None,
                         _: dict = Depends(require("inventaris", 1))):
    flt: dict = {}
    if room_id:
        flt["room_id"] = room_id
    if category_id:
        flt["category_id"] = category_id
    docs = await db.inventory.find(flt, {"_id": 0}).sort("created_at", 1).to_list(5000)
    if q and q.strip():
        needle = q.strip().lower()
        docs = [d for d in docs if any(needle in str(v).lower() for v in d.get("values", {}).values())]
    rooms, cats = await option_map("rooms"), await option_map("inv_categories")
    title = next((f["id"] for f in await field_defs("inventaris") if f.get("locked")), None)
    docs.sort(key=lambda d: str(d.get("values", {}).get(title, "")).lower())
    return [_inv_out(d, rooms, cats) for d in docs]


@router.post("/inventory", response_model=InventoryOut)
async def create_inventory(body: InventoryIn, user: dict = Depends(require("inventaris", 2))):
    doc = {"id": new_id(), **await _check_inv_input(body), "created_by": user["id"],
           "created_by_name": user["full_name"], "created_at": now_utc(), "updated_at": now_utc()}
    await db.inventory.insert_one(dict(doc))
    return _inv_out(doc, await option_map("rooms"), await option_map("inv_categories"))


@router.put("/inventory/{inv_id}", response_model=InventoryOut)
async def update_inventory(inv_id: str, body: InventoryIn, _: dict = Depends(require("inventaris", 3))):
    d = await db.inventory.find_one({"id": inv_id}, {"_id": 0})
    if not d:
        raise HTTPException(status_code=404, detail="Barang inventaris tidak ditemukan.")
    upd = {**await _check_inv_input(body), "updated_at": now_utc()}
    await db.inventory.update_one({"id": inv_id}, {"$set": upd})
    return _inv_out({**d, **upd}, await option_map("rooms"), await option_map("inv_categories"))


@router.delete("/inventory/{inv_id}")
async def delete_inventory(inv_id: str, _: dict = Depends(require("inventaris", 3))):
    res = await db.inventory.delete_one({"id": inv_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Barang inventaris tidak ditemukan.")
    return {"ok": True}
