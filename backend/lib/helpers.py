"""Shared lookups, formatting and stock operations."""

import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import HTTPException

from lib.dates import today_iso
from lib.db import db

APP_TZ = "Asia/Jakarta"
BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus",
         "September", "Oktober", "November", "Desember"]


def new_id() -> str:
    return str(uuid.uuid4())


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def today() -> str:
    return today_iso(APP_TZ)


def aware(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


def fmt_date(iso: str) -> str:
    try:
        y, m, d = iso.split("-")
        return f"{d} {BULAN[int(m) - 1]} {y}"
    except Exception:
        return iso


def fmt_qty(q: float) -> str:
    q = round(q, 2)
    if q == int(q):
        return f"{int(q):,}".replace(",", ".")
    return f"{q:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


def fmt_rupiah(n: int) -> str:
    return "Rp" + f"{int(n):,}".replace(",", ".")


def clean_qty(q: float) -> float:
    return max(0.0, round(q, 2))


def item_status(stock: float, min_stock: float) -> str:
    if stock <= 0.0001:
        return "habis"
    if stock <= min_stock:
        return "menipis"
    return "cukup"


async def option_map(collection: str) -> dict[str, str]:
    return {d["id"]: d["name"] async for d in db[collection].find({}, {"_id": 0, "id": 1, "name": 1})}


async def item_map() -> dict[str, dict]:
    return {d["id"]: d async for d in db.items.find({}, {"_id": 0})}


def to_item_out(doc: dict, cats: dict, units: dict) -> dict:
    stock = clean_qty(doc.get("stock", 0))
    return {
        "id": doc["id"],
        "name": doc["name"],
        "category_id": doc["category_id"],
        "category_name": cats.get(doc["category_id"], "-"),
        "unit_id": doc["unit_id"],
        "unit_name": units.get(doc["unit_id"], "-"),
        "stock": stock,
        "min_stock": doc.get("min_stock", 5),
        "status": item_status(stock, doc.get("min_stock", 5)),
        "updated_at": aware(doc["updated_at"]),
    }


def _item_bits(doc: dict, items: dict, cats: dict, units: dict) -> dict:
    item = items.get(doc["item_id"], {})
    return {
        "item_name": item.get("name", "(barang dihapus)"),
        "category_name": cats.get(item.get("category_id", ""), "-"),
        "unit_name": units.get(item.get("unit_id", ""), "-"),
    }


def to_incoming_out(doc: dict, items: dict, cats: dict, units: dict) -> dict:
    return {
        **{k: doc[k] for k in ("id", "item_id", "quantity", "date", "created_by_name")},
        "giver": doc.get("giver", ""),
        "note": doc.get("note", ""),
        "created_at": aware(doc["created_at"]),
        **_item_bits(doc, items, cats, units),
    }


def to_outgoing_out(doc: dict, items: dict, cats: dict, units: dict, reasons: dict) -> dict:
    return {
        **{k: doc[k] for k in ("id", "item_id", "quantity", "date", "reason_id", "created_by_name")},
        "reason_name": reasons.get(doc["reason_id"], "-"),
        "other_note": doc.get("other_note", ""),
        "created_at": aware(doc["created_at"]),
        **_item_bits(doc, items, cats, units),
    }


def to_donation_out(doc: dict) -> dict:
    return {
        **{k: doc[k] for k in ("id", "donor_name", "amount", "date", "created_by_name")},
        "note": doc.get("note", ""),
        "created_at": aware(doc["created_at"]),
    }


async def record_filter(start: Optional[str], end: Optional[str], q: Optional[str],
                        category_id: Optional[str]) -> dict:
    """Mongo filter for barang masuk/keluar by date range, item name and category."""
    flt: dict = {}
    if start or end:
        flt["date"] = {}
        if start:
            flt["date"]["$gte"] = start
        if end:
            flt["date"]["$lte"] = end
    if q or category_id:
        item_q: dict = {}
        if q:
            item_q["name"] = {"$regex": q.strip(), "$options": "i"}
        if category_id:
            item_q["category_id"] = category_id
        ids = [d["id"] async for d in db.items.find(item_q, {"_id": 0, "id": 1})]
        flt["item_id"] = {"$in": ids}
    return flt


async def change_stock(item_id: str, delta: float) -> bool:
    """Atomically add delta to stock. A negative delta only applies if stock stays >= 0."""
    delta = round(delta, 2)
    upd = {"$inc": {"stock": delta}, "$set": {"updated_at": now_utc()}}
    if delta >= 0:
        res = await db.items.update_one({"id": item_id}, upd)
        return res.matched_count == 1
    res = await db.items.update_one({"id": item_id, "stock": {"$gte": -delta - 1e-9}}, upd)
    return res.modified_count == 1


async def get_item_or_404(item_id: str) -> dict:
    item = await db.items.find_one({"id": item_id}, {"_id": 0})
    if not item:
        raise HTTPException(status_code=404, detail="Barang tidak ditemukan.")
    return item


def stock_error(item: dict, units: dict) -> HTTPException:
    unit = units.get(item["unit_id"], "")
    return HTTPException(
        status_code=400,
        detail=f"Stok tidak mencukupi. Stok {item['name']} yang tersedia: {fmt_qty(clean_qty(item['stock']))} {unit}.",
    )
