"""Sumbangan uang + beranda."""

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException

from lib.auth import admin_user, current_user
from lib.db import db
from lib.helpers import (item_map, new_id, now_utc, option_map, to_donation_out, to_incoming_out,
                         to_item_out, to_outgoing_out, today)
from models.schemas import DashboardOut, DonationCreate, DonationOut, DonationSummary, ItemOut

router = APIRouter()


async def _sum(flt: dict) -> int:
    res = await db.donations.aggregate([{"$match": flt}, {"$group": {"_id": None, "t": {"$sum": "$amount"}}}]).to_list(1)
    return int(res[0]["t"]) if res else 0


def _month_filter() -> dict:
    month = today()[:7]
    return {"date": {"$gte": f"{month}-01", "$lte": f"{month}-31"}}


@router.get("/donations", response_model=list[DonationOut])
async def list_donations(start: Optional[str] = None, end: Optional[str] = None, q: Optional[str] = None,
                         limit: int = 1000, _: dict = Depends(current_user)):
    flt: dict = {}
    if start or end:
        flt["date"] = {}
        if start:
            flt["date"]["$gte"] = start
        if end:
            flt["date"]["$lte"] = end
    if q:
        flt["donor_name"] = {"$regex": q.strip(), "$options": "i"}
    docs = await db.donations.find(flt, {"_id": 0}).sort([("date", -1), ("created_at", -1)]).to_list(limit)
    return [DonationOut(**to_donation_out(d)) for d in docs]


@router.get("/donations/summary", response_model=DonationSummary)
async def donation_summary(_: dict = Depends(current_user)):
    return DonationSummary(today=await _sum({"date": today()}), month=await _sum(_month_filter()), total=await _sum({}))


@router.post("/donations", response_model=DonationOut)
async def create_donation(body: DonationCreate, user: dict = Depends(current_user)):
    doc = {"id": new_id(), "donor_name": body.donor_name.strip(), "amount": body.amount, "date": body.date,
           "note": body.note.strip(), "created_by": user["id"], "created_by_name": user["full_name"],
           "created_at": now_utc()}
    await db.donations.insert_one(dict(doc))
    return DonationOut(**to_donation_out(doc))


@router.put("/donations/{record_id}", response_model=DonationOut)
async def update_donation(record_id: str, body: DonationCreate, _: dict = Depends(admin_user)):
    rec = await db.donations.find_one({"id": record_id}, {"_id": 0})
    if not rec:
        raise HTTPException(status_code=404, detail="Catatan tidak ditemukan.")
    upd = {"donor_name": body.donor_name.strip(), "amount": body.amount, "date": body.date,
           "note": body.note.strip(), "updated_at": now_utc()}
    await db.donations.update_one({"id": record_id}, {"$set": upd})
    return DonationOut(**to_donation_out({**rec, **upd}))


@router.delete("/donations/{record_id}")
async def delete_donation(record_id: str, _: dict = Depends(admin_user)):
    res = await db.donations.delete_one({"id": record_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Catatan tidak ditemukan.")
    return {"ok": True}


@router.get("/dashboard", response_model=DashboardOut)
async def dashboard(_: dict = Depends(current_user)):
    month = _month_filter()
    items, cats, units, reasons = (await item_map(), await option_map("categories"),
                                   await option_map("units"), await option_map("reasons"))
    inc = await db.incoming.find({}, {"_id": 0}).sort([("date", -1), ("created_at", -1)]).to_list(5)
    out = await db.outgoing.find({}, {"_id": 0}).sort([("date", -1), ("created_at", -1)]).to_list(5)
    don = await db.donations.find({}, {"_id": 0}).sort([("date", -1), ("created_at", -1)]).to_list(5)
    all_items = [to_item_out(i, cats, units) for i in items.values()]
    low = sorted([i for i in all_items if i["status"] != "cukup"], key=lambda i: i["stock"])[:8]
    return DashboardOut(
        today=today(),
        item_types=sum(1 for i in all_items if i["stock"] > 0),
        incoming_month=await db.incoming.count_documents(month),
        outgoing_month=await db.outgoing.count_documents(month),
        donation_month=await _sum(month),
        recent_incoming=[to_incoming_out(d, items, cats, units) for d in inc],
        recent_outgoing=[to_outgoing_out(d, items, cats, units, reasons) for d in out],
        recent_donations=[to_donation_out(d) for d in don],
        low_stock=[ItemOut(**i) for i in low],
    )
