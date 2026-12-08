"""Formulir yang bisa diatur + Data Oma / Pengurus / Karyawan."""

import re
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException

from lib.auth import current_user, ensure_level
from lib.db import db
from lib.fields import FIELD_TYPES, clean_values, entity_module, field_defs
from lib.helpers import new_id, now_utc
from models.schemas import FieldDefIn, FieldDefOut, MoveIn, PersonIn, PersonOut

router = APIRouter()
PEOPLE = {"oma", "pengurus", "karyawan"}


def _clean_def(body: FieldDefIn) -> dict:
    if body.type not in FIELD_TYPES:
        raise HTTPException(status_code=400, detail="Jenis isian tidak dikenal.")
    options = [o.strip() for o in body.options if o.strip()]
    options = list(dict.fromkeys(options))
    if body.type == "pilihan" and len(options) < 2:
        raise HTTPException(status_code=400, detail="Isian pilihan membutuhkan minimal 2 pilihan.")
    return {"label": body.label.strip(), "type": body.type, "options": options if body.type == "pilihan" else [],
            "required": body.required}


async def _def_or_404(entity: str, field_id: str) -> dict:
    d = await db.field_defs.find_one({"id": field_id, "entity": entity}, {"_id": 0})
    if not d:
        raise HTTPException(status_code=404, detail="Isian tidak ditemukan.")
    return d


@router.get("/fields/{entity}", response_model=list[FieldDefOut])
async def list_fields(entity: str, user: dict = Depends(current_user)):
    ensure_level(user, entity_module(entity), 1)
    return [FieldDefOut(**d) for d in await field_defs(entity)]


@router.post("/fields/{entity}", response_model=FieldDefOut)
async def create_field(entity: str, body: FieldDefIn, user: dict = Depends(current_user)):
    ensure_level(user, entity_module(entity), 3)
    defs = await field_defs(entity)
    data = _clean_def(body)
    if any(d["label"].lower() == data["label"].lower() for d in defs):
        raise HTTPException(status_code=400, detail=f"Isian \"{data['label']}\" sudah ada.")
    doc = {"id": new_id(), "entity": entity, **data, "locked": False,
           "order": (max((d["order"] for d in defs), default=-1) + 1), "created_at": now_utc()}
    await db.field_defs.insert_one(dict(doc))
    return FieldDefOut(**doc)


@router.put("/fields/{entity}/{field_id}", response_model=FieldDefOut)
async def update_field(entity: str, field_id: str, body: FieldDefIn, user: dict = Depends(current_user)):
    ensure_level(user, entity_module(entity), 3)
    d = await _def_or_404(entity, field_id)
    data = _clean_def(body)
    if d.get("locked"):  # title field: only the label may change, it stays required text
        data = {"label": data["label"], "type": "teks", "options": [], "required": True}
    if await db.field_defs.find_one({"entity": entity, "id": {"$ne": field_id},
                                     "label": {"$regex": f"^{re.escape(data['label'])}$", "$options": "i"}}):
        raise HTTPException(status_code=400, detail=f"Isian \"{data['label']}\" sudah ada.")
    await db.field_defs.update_one({"id": field_id}, {"$set": data})
    return FieldDefOut(**{**d, **data})


@router.delete("/fields/{entity}/{field_id}")
async def delete_field(entity: str, field_id: str, user: dict = Depends(current_user)):
    ensure_level(user, entity_module(entity), 3)
    d = await _def_or_404(entity, field_id)
    if d.get("locked"):
        raise HTTPException(status_code=400, detail=f"Isian \"{d['label']}\" adalah isian utama dan tidak bisa dihapus.")
    await db.field_defs.delete_one({"id": field_id})
    return {"ok": True}


@router.post("/fields/{entity}/{field_id}/move", response_model=list[FieldDefOut])
async def move_field(entity: str, field_id: str, body: MoveIn, user: dict = Depends(current_user)):
    ensure_level(user, entity_module(entity), 3)
    defs = await field_defs(entity)
    idx = next((i for i, d in enumerate(defs) if d["id"] == field_id), None)
    if idx is None:
        raise HTTPException(status_code=404, detail="Isian tidak ditemukan.")
    j = idx - 1 if body.direction == "up" else idx + 1
    if 0 <= j < len(defs):
        defs[idx], defs[j] = defs[j], defs[idx]
        for i, d in enumerate(defs):
            await db.field_defs.update_one({"id": d["id"]}, {"$set": {"order": i}})
            d["order"] = i
    return [FieldDefOut(**d) for d in defs]


# ---------- Data Oma / Pengurus / Karyawan ----------
def _people_entity(entity: str) -> str:
    if entity not in PEOPLE:
        raise HTTPException(status_code=404, detail="Halaman tidak ditemukan.")
    return entity


def _person_out(d: dict) -> PersonOut:
    return PersonOut(id=d["id"], entity=d["entity"], values=d.get("values", {}), created_by_name=d["created_by_name"],
                     created_at=d["created_at"], updated_at=d.get("updated_at", d["created_at"]))


@router.get("/people/{entity}", response_model=list[PersonOut])
async def list_people(entity: str, q: Optional[str] = None, user: dict = Depends(current_user)):
    ensure_level(user, _people_entity(entity), 1)
    docs = await db.people.find({"entity": entity}, {"_id": 0}).sort("created_at", 1).to_list(5000)
    if q and q.strip():
        needle = q.strip().lower()
        docs = [d for d in docs if any(needle in str(v).lower() for v in d.get("values", {}).values())]
    return [_person_out(d) for d in docs]


@router.post("/people/{entity}", response_model=PersonOut)
async def create_person(entity: str, body: PersonIn, user: dict = Depends(current_user)):
    ensure_level(user, _people_entity(entity), 2)
    doc = {"id": new_id(), "entity": entity, "values": await clean_values(entity, body.values),
           "created_by": user["id"], "created_by_name": user["full_name"], "created_at": now_utc(), "updated_at": now_utc()}
    await db.people.insert_one(dict(doc))
    return _person_out(doc)


@router.put("/people/{entity}/{person_id}", response_model=PersonOut)
async def update_person(entity: str, person_id: str, body: PersonIn, user: dict = Depends(current_user)):
    ensure_level(user, _people_entity(entity), 3)
    d = await db.people.find_one({"id": person_id, "entity": entity}, {"_id": 0})
    if not d:
        raise HTTPException(status_code=404, detail="Data tidak ditemukan.")
    upd = {"values": await clean_values(entity, body.values), "updated_at": now_utc()}
    await db.people.update_one({"id": person_id}, {"$set": upd})
    return _person_out({**d, **upd})


@router.delete("/people/{entity}/{person_id}")
async def delete_person(entity: str, person_id: str, user: dict = Depends(current_user)):
    ensure_level(user, _people_entity(entity), 3)
    res = await db.people.delete_one({"id": person_id, "entity": entity})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Data tidak ditemukan.")
    return {"ok": True}
