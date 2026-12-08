"""Custom form fields (field_defs) and value validation for Data Oma/Pengurus/Karyawan/Inventaris."""

import re

from fastapi import HTTPException

from lib.db import db

ENTITY_MODULE = {"oma": "oma", "pengurus": "pengurus", "karyawan": "karyawan", "inventaris": "inventaris"}
FIELD_TYPES = ("teks", "catatan", "tanggal", "angka", "telepon", "pilihan")


def entity_module(entity: str) -> str:
    if entity not in ENTITY_MODULE:
        raise HTTPException(status_code=404, detail="Halaman tidak ditemukan.")
    return ENTITY_MODULE[entity]


async def field_defs(entity: str) -> list[dict]:
    return await db.field_defs.find({"entity": entity}, {"_id": 0}).sort("order", 1).to_list(200)


async def clean_values(entity: str, values: dict) -> dict[str, str]:
    out: dict[str, str] = {}
    for d in await field_defs(entity):
        v = str(values.get(d["id"], "") or "").strip()
        label = d["label"]
        if not v:
            if d.get("required"):
                raise HTTPException(status_code=400, detail=f"Mohon isi \"{label}\".")
            continue
        t = d["type"]
        if t == "tanggal" and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", v):
            raise HTTPException(status_code=400, detail=f"\"{label}\" harus berupa tanggal.")
        if t == "angka":
            try:
                float(v.replace(",", "."))
            except ValueError:
                raise HTTPException(status_code=400, detail=f"\"{label}\" harus berupa angka.")
        if t == "telepon" and not re.fullmatch(r"[0-9+\-\s().]{6,20}", v):
            raise HTTPException(status_code=400, detail=f"Nomor di \"{label}\" tidak valid. Gunakan angka saja.")
        if t == "pilihan" and v not in d.get("options", []):
            raise HTTPException(status_code=400, detail=f"Pilihan untuk \"{label}\" tidak tersedia.")
        out[d["id"]] = v[:2000]
    return out
