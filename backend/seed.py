"""Idempotent seed: master data, default accounts, and sample records (only into empty collections)."""

import asyncio
from datetime import date, timedelta

from lib.auth import hash_password
from lib.db import db, ensure_indexes
from lib.helpers import new_id, now_utc, today

CATEGORIES = ["Makanan", "Minuman", "Obat-obatan", "Perlengkapan Kebersihan", "Pakaian", "Perlengkapan Tidur",
              "Peralatan Rumah Tangga", "Peralatan Kesehatan", "Lainnya"]
REASONS = ["Kebutuhan penghuni panti", "Kebutuhan dapur", "Kebutuhan makan sehari-hari",
           "Kebutuhan operasional panti", "Perlengkapan kebersihan", "Barang rusak", "Barang kedaluwarsa",
           "Dibagikan kepada penghuni", "Lainnya"]
UNITS = ["Pcs", "Dus", "Kg", "Gram", "Liter", "Botol", "Karung", "Paket", "Unit"]


async def seed_options(coll: str, names: list[str]) -> dict[str, str]:
    if await db[coll].count_documents({}) == 0:
        await db[coll].insert_many([{"id": new_id(), "name": n, "active": True, "order": i, "created_at": now_utc()}
                                    for i, n in enumerate(names)])
    return {d["name"]: d["id"] async for d in db[coll].find({}, {"_id": 0})}


async def main() -> None:
    await ensure_indexes()
    cats = await seed_options("categories", CATEGORIES)
    reasons = await seed_options("reasons", REASONS)
    units = await seed_options("units", UNITS)

    users = {
        "admin": ("Ibu Maria (Admin)", "admin123", "admin"),
        "petugas": ("Bapak Yosef", "petugas123", "petugas"),
    }
    for username, (full_name, pw, role) in users.items():
        if not await db.users.find_one({"username": username}):
            await db.users.insert_one({"id": new_id(), "username": username, "full_name": full_name, "role": role,
                                       "active": True, "password_hash": hash_password(pw), "created_at": now_utc()})
    admin = await db.users.find_one({"username": "admin"})
    petugas = await db.users.find_one({"username": "petugas"})

    if await db.items.count_documents({}) == 0:
        t = date.fromisoformat(today())

        def d(days: int) -> str:
            return max(t - timedelta(days=days), t.replace(day=1)).isoformat()

        samples = [  # name, category, unit, masuk, keluar, giver
            ("Beras", "Makanan", "Kg", 60, 10, "Bapak Andi"),
            ("Minyak Goreng", "Makanan", "Liter", 24, 4, "Gereja Santo Paulus"),
            ("Sabun Mandi", "Perlengkapan Kebersihan", "Pcs", 40, 5, "Ibu Lestari"),
            ("Susu Lansia", "Minuman", "Dus", 10, 7, "PT Sehat Sentosa"),
            ("Popok Dewasa", "Perlengkapan Kebersihan", "Paket", 6, 3, ""),
            ("Vitamin C", "Obat-obatan", "Botol", 4, 4, "Apotek Kasih"),
        ]
        for i, (name, cat, unit, qin, qout, giver) in enumerate(samples):
            item_id = new_id()
            stock = qin - qout
            await db.items.insert_one({"id": item_id, "name": name, "name_lower": name.lower(), "category_id": cats[cat],
                                       "unit_id": units[unit], "stock": float(stock), "min_stock": 5.0,
                                       "created_at": now_utc(), "updated_at": now_utc()})
            await db.incoming.insert_one({"id": new_id(), "item_id": item_id, "quantity": float(qin), "date": d(6 - i % 3),
                                          "giver": giver, "note": "", "created_by": petugas["id"],
                                          "created_by_name": petugas["full_name"], "created_at": now_utc()})
            await db.outgoing.insert_one({"id": new_id(), "item_id": item_id, "quantity": float(qout), "date": d(i % 3),
                                          "reason_id": reasons["Kebutuhan dapur" if cat == "Makanan" else "Kebutuhan penghuni panti"],
                                          "other_note": "", "created_by": admin["id"],
                                          "created_by_name": admin["full_name"], "created_at": now_utc()})

    if await db.donations.count_documents({}) == 0:
        t = today()
        for donor, amount, by in [("Bapak Andi", 1_000_000, petugas), ("Keluarga Wijaya", 2_500_000, admin),
                                  ("Hamba Tuhan", 500_000, petugas)]:
            await db.donations.insert_one({"id": new_id(), "donor_name": donor, "amount": amount, "date": t, "note": "",
                                           "created_by": by["id"], "created_by_name": by["full_name"],
                                           "created_at": now_utc()})
    print("Seed selesai.")


if __name__ == "__main__":
    asyncio.run(main())
