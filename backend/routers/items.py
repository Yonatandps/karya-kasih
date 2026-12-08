"""Daftar barang (stok), barang masuk, barang keluar."""

import re
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException

from lib.auth import require
from lib.db import db
from lib.helpers import (change_stock, get_item_or_404, item_map, new_id, now_utc, option_map,
                         record_filter, stock_error, to_incoming_out, to_item_out, to_outgoing_out)
from models.schemas import (IncomingCreate, IncomingOut, IncomingUpdate, ItemOut, ItemUpdate,
                            OutgoingCreate, OutgoingOut, OutgoingUpdate)

router = APIRouter()

SHRINK_ERROR = "Perubahan tidak bisa disimpan karena stok akan menjadi minus. Sebagian barang ini sudah dikeluarkan."


async def _check_option(coll: str, option_id: str, label: str) -> dict:
    doc = await db[coll].find_one({"id": option_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=400, detail=f"{label} tidak ditemukan. Mohon pilih kembali.")
    return doc


# ---------- Barang / stok ----------
@router.get("/items", response_model=list[ItemOut])
async def list_items(_: dict = Depends(require("barang", 1))):
    cats, units = await option_map("categories"), await option_map("units")
    docs = await db.items.find({}, {"_id": 0}).sort("name_lower", 1).to_list(5000)
    return [ItemOut(**to_item_out(d, cats, units)) for d in docs]


@router.put("/items/{item_id}", response_model=ItemOut)
async def update_item(item_id: str, body: ItemUpdate, _: dict = Depends(require("barang", 3))):
    await get_item_or_404(item_id)
    name = body.name.strip()
    if await db.items.find_one({"name_lower": name.lower(), "id": {"$ne": item_id}}):
        raise HTTPException(status_code=400, detail=f"Barang \"{name}\" sudah ada.")
    await _check_option("categories", body.category_id, "Kategori")
    await _check_option("units", body.unit_id, "Satuan")
    await db.items.update_one({"id": item_id}, {"$set": {
        "name": name, "name_lower": name.lower(), "category_id": body.category_id,
        "unit_id": body.unit_id, "min_stock": body.min_stock, "updated_at": now_utc()}})
    cats, units = await option_map("categories"), await option_map("units")
    return ItemOut(**to_item_out(await get_item_or_404(item_id), cats, units))


@router.delete("/items/{item_id}")
async def delete_item(item_id: str, _: dict = Depends(require("barang", 3))):
    await get_item_or_404(item_id)
    used = await db.incoming.count_documents({"item_id": item_id}) + await db.outgoing.count_documents({"item_id": item_id})
    if used:
        raise HTTPException(status_code=400, detail="Barang ini sudah memiliki catatan. Hapus dulu catatannya di menu Riwayat.")
    await db.items.delete_one({"id": item_id})
    return {"ok": True}


# ---------- Barang masuk ----------
@router.get("/incoming", response_model=list[IncomingOut])
async def list_incoming(start: Optional[str] = None, end: Optional[str] = None, q: Optional[str] = None,
                        category_id: Optional[str] = None, limit: int = 1000, _: dict = Depends(require("barang", 1))):
    flt = await record_filter(start, end, q, category_id)
    docs = await db.incoming.find(flt, {"_id": 0}).sort([("date", -1), ("created_at", -1)]).to_list(limit)
    items, cats, units = await item_map(), await option_map("categories"), await option_map("units")
    return [IncomingOut(**to_incoming_out(d, items, cats, units)) for d in docs]


@router.post("/incoming", response_model=IncomingOut)
async def create_incoming(body: IncomingCreate, user: dict = Depends(require("barang", 2))):
    if body.item_id:
        item = await get_item_or_404(body.item_id)
    elif body.new_item:
        name = body.new_item.name.strip()
        existing = await db.items.find_one({"name_lower": name.lower()}, {"_id": 0})
        if existing:
            item = existing
        else:
            await _check_option("categories", body.new_item.category_id, "Kategori")
            await _check_option("units", body.new_item.unit_id, "Satuan")
            item = {"id": new_id(), "name": name, "name_lower": name.lower(),
                    "category_id": body.new_item.category_id, "unit_id": body.new_item.unit_id,
                    "stock": 0.0, "min_stock": 5.0, "created_at": now_utc(), "updated_at": now_utc()}
            await db.items.insert_one(dict(item))
    else:
        raise HTTPException(status_code=400, detail="Mohon pilih atau tulis nama barang.")

    doc = {"id": new_id(), "item_id": item["id"], "quantity": round(body.quantity, 2), "date": body.date,
           "giver": body.giver.strip(), "note": body.note.strip(), "created_by": user["id"],
           "created_by_name": user["full_name"], "created_at": now_utc()}
    await db.incoming.insert_one(dict(doc))
    await change_stock(item["id"], doc["quantity"])
    items, cats, units = await item_map(), await option_map("categories"), await option_map("units")
    return IncomingOut(**to_incoming_out(doc, items, cats, units))


@router.put("/incoming/{record_id}", response_model=IncomingOut)
async def update_incoming(record_id: str, body: IncomingUpdate, _: dict = Depends(require("barang", 3))):
    rec = await db.incoming.find_one({"id": record_id}, {"_id": 0})
    if not rec:
        raise HTTPException(status_code=404, detail="Catatan tidak ditemukan.")
    qty = round(body.quantity, 2)
    if not await change_stock(rec["item_id"], qty - rec["quantity"]):
        raise HTTPException(status_code=400, detail=SHRINK_ERROR)
    upd = {"quantity": qty, "date": body.date, "giver": body.giver.strip(), "note": body.note.strip(),
           "updated_at": now_utc()}
    await db.incoming.update_one({"id": record_id}, {"$set": upd})
    items, cats, units = await item_map(), await option_map("categories"), await option_map("units")
    return IncomingOut(**to_incoming_out({**rec, **upd}, items, cats, units))


@router.delete("/incoming/{record_id}")
async def delete_incoming(record_id: str, _: dict = Depends(require("barang", 3))):
    rec = await db.incoming.find_one({"id": record_id}, {"_id": 0})
    if not rec:
        raise HTTPException(status_code=404, detail="Catatan tidak ditemukan.")
    if not await change_stock(rec["item_id"], -rec["quantity"]):
        raise HTTPException(status_code=400, detail="Catatan tidak bisa dihapus karena stok akan menjadi minus. Sebagian barang ini sudah dikeluarkan.")
    await db.incoming.delete_one({"id": record_id})
    return {"ok": True}


# ---------- Barang keluar ----------
async def _validate_reason(reason_id: str, other_note: str) -> None:
    reason = await _check_option("reasons", reason_id, "Keterangan")
    if re.fullmatch(r"\s*lainnya\s*", reason["name"], re.I) and not other_note.strip():
        raise HTTPException(status_code=400, detail="Mohon isi penjelasan untuk keterangan \"Lainnya\".")


@router.get("/outgoing", response_model=list[OutgoingOut])
async def list_outgoing(start: Optional[str] = None, end: Optional[str] = None, q: Optional[str] = None,
                        category_id: Optional[str] = None, limit: int = 1000, _: dict = Depends(require("barang", 1))):
    flt = await record_filter(start, end, q, category_id)
    docs = await db.outgoing.find(flt, {"_id": 0}).sort([("date", -1), ("created_at", -1)]).to_list(limit)
    items, cats, units, reasons = (await item_map(), await option_map("categories"),
                                   await option_map("units"), await option_map("reasons"))
    return [OutgoingOut(**to_outgoing_out(d, items, cats, units, reasons)) for d in docs]


@router.post("/outgoing", response_model=OutgoingOut)
async def create_outgoing(body: OutgoingCreate, user: dict = Depends(require("barang", 2))):
    item = await get_item_or_404(body.item_id)
    await _validate_reason(body.reason_id, body.other_note)
    qty = round(body.quantity, 2)
    if not await change_stock(item["id"], -qty):
        raise stock_error(await get_item_or_404(item["id"]), await option_map("units"))
    doc = {"id": new_id(), "item_id": item["id"], "quantity": qty, "date": body.date,
           "reason_id": body.reason_id, "other_note": body.other_note.strip(), "created_by": user["id"],
           "created_by_name": user["full_name"], "created_at": now_utc()}
    try:
        await db.outgoing.insert_one(dict(doc))
    except Exception:
        await change_stock(item["id"], qty)  # roll back the stock change
        raise
    items, cats, units, reasons = (await item_map(), await option_map("categories"),
                                   await option_map("units"), await option_map("reasons"))
    return OutgoingOut(**to_outgoing_out(doc, items, cats, units, reasons))


@router.put("/outgoing/{record_id}", response_model=OutgoingOut)
async def update_outgoing(record_id: str, body: OutgoingUpdate, _: dict = Depends(require("barang", 3))):
    rec = await db.outgoing.find_one({"id": record_id}, {"_id": 0})
    if not rec:
        raise HTTPException(status_code=404, detail="Catatan tidak ditemukan.")
    await _validate_reason(body.reason_id, body.other_note)
    qty = round(body.quantity, 2)
    if not await change_stock(rec["item_id"], rec["quantity"] - qty):
        raise stock_error(await get_item_or_404(rec["item_id"]), await option_map("units"))
    upd = {"quantity": qty, "date": body.date, "reason_id": body.reason_id,
           "other_note": body.other_note.strip(), "updated_at": now_utc()}
    await db.outgoing.update_one({"id": record_id}, {"$set": upd})
    items, cats, units, reasons = (await item_map(), await option_map("categories"),
                                   await option_map("units"), await option_map("reasons"))
    return OutgoingOut(**to_outgoing_out({**rec, **upd}, items, cats, units, reasons))


@router.delete("/outgoing/{record_id}")
async def delete_outgoing(record_id: str, _: dict = Depends(require("barang", 3))):
    rec = await db.outgoing.find_one({"id": record_id}, {"_id": 0})
    if not rec:
        raise HTTPException(status_code=404, detail="Catatan tidak ditemukan.")
    await db.outgoing.delete_one({"id": record_id})
    await change_stock(rec["item_id"], rec["quantity"])
    return {"ok": True}
