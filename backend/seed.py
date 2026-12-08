"""Preview-only seed: runs the startup bootstrap, then adds test accounts and sample records
(only into empty collections). Production gets master data + migration from the startup bootstrap only."""

import asyncio
from datetime import date, timedelta

from lib.auth import hash_password
from lib.bootstrap import bootstrap
from lib.db import db, ensure_indexes
from lib.helpers import new_id, now_utc, today


async def _role_id(name: str) -> str:
    return (await db.roles.find_one({"name": name}))["id"]


async def _fields(entity: str) -> dict[str, str]:
    return {d["label"]: d["id"] async for d in db.field_defs.find({"entity": entity}, {"_id": 0})}


async def main() -> None:
    await ensure_indexes()
    await bootstrap()
    cats = {d["name"]: d["id"] async for d in db.categories.find({}, {"_id": 0})}
    reasons = {d["name"]: d["id"] async for d in db.reasons.find({}, {"_id": 0})}
    units = {d["name"]: d["id"] async for d in db.units.find({}, {"_id": 0})}

    accounts = {  # username: (full name, password, role)
        "admin": ("Ibu Maria (Ketua)", "admin123", "Ketua"),
        "admin_oma": ("Ibu Rina (Data Oma)", "oma123", "Admin Data Oma & Karyawan"),
        "admin_barang": ("Bapak Yosef (Barang)", "barang123", "Admin Barang & Inventaris"),
        "admin_donasi": ("Ibu Lestari (Donasi)", "donasi123", "Admin Donasi"),
    }
    for username, (full_name, pw, role) in accounts.items():
        if not await db.users.find_one({"username": username}):
            await db.users.insert_one({"id": new_id(), "username": username, "full_name": full_name,
                                       "role_id": await _role_id(role), "active": True,
                                       "password_hash": hash_password(pw), "created_at": now_utc()})
    admin = await db.users.find_one({"username": "admin"})

    if await db.items.count_documents({}) == 0:
        t = date.fromisoformat(today())

        def d(days: int) -> str:
            return max(t - timedelta(days=days), t.replace(day=1)).isoformat()

        samples = [("Beras", "Makanan", "Kg", 60, 10, "Bapak Andi"), ("Minyak Goreng", "Makanan", "Liter", 24, 4, ""),
                   ("Sabun Mandi", "Perlengkapan Kebersihan", "Pcs", 40, 5, "Ibu Lestari")]
        for i, (name, cat, unit, qin, qout, giver) in enumerate(samples):
            item_id = new_id()
            await db.items.insert_one({"id": item_id, "name": name, "name_lower": name.lower(), "category_id": cats[cat],
                                       "unit_id": units[unit], "stock": float(qin - qout), "min_stock": 5.0,
                                       "created_at": now_utc(), "updated_at": now_utc()})
            await db.incoming.insert_one({"id": new_id(), "item_id": item_id, "quantity": float(qin), "date": d(3),
                                          "giver": giver, "note": "", "created_by": admin["id"],
                                          "created_by_name": admin["full_name"], "created_at": now_utc()})
            await db.outgoing.insert_one({"id": new_id(), "item_id": item_id, "quantity": float(qout), "date": d(i),
                                          "reason_id": reasons["Kebutuhan dapur"], "other_note": "",
                                          "created_by": admin["id"], "created_by_name": admin["full_name"],
                                          "created_at": now_utc()})

    if await db.people.count_documents({}) == 0:
        f = await _fields("oma")
        for nama, lahir, wali, telp, status in [("Oma Sri Wahyuni", "1938-04-12", "Bapak Hendra (anak)", "081234567890", "Aktif"),
                                                ("Oma Theresia", "1941-09-03", "Ibu Maria (keponakan)", "081298765432", "Aktif")]:
            await db.people.insert_one({"id": new_id(), "entity": "oma", "values": {
                f["Nama"]: nama, f["Tanggal Lahir"]: lahir, f["Nama Keluarga / Wali"]: wali,
                f["No. Telp Keluarga"]: telp, f["Status"]: status}, "created_by": admin["id"],
                "created_by_name": admin["full_name"], "created_at": now_utc(), "updated_at": now_utc()})
        for entity, rows in [("karyawan", [("Suster Ani", "1990-02-01", "2020-06-15", "Bapak Joko", "081311112222")]),
                             ("pengurus", [("Bapak Stefanus", "1965-07-20", "2015-01-10", "-", "081322223333")])]:
            f = await _fields(entity)
            for nama, lahir, masuk, ortu, hp in rows:
                await db.people.insert_one({"id": new_id(), "entity": entity, "values": {
                    f["Nama"]: nama, f["Tanggal Lahir"]: lahir, f["Tanggal Masuk"]: masuk,
                    f["Nama Orang Tua / Wali"]: ortu, f["No. HP"]: hp}, "created_by": admin["id"],
                    "created_by_name": admin["full_name"], "created_at": now_utc(), "updated_at": now_utc()})

    if await db.inventory.count_documents({}) == 0:
        f = await _fields("inventaris")
        rooms = {d["name"]: d["id"] async for d in db.rooms.find({}, {"_id": 0})}
        icats = {d["name"]: d["id"] async for d in db.inv_categories.find({}, {"_id": 0})}
        for nama, room, cat, qty, kondisi in [("Kulkas 2 Pintu", "Dapur", "Elektronik", 1, "Baik"),
                                              ("Kasur Pasien", "Ruang Tidur Oma", "Perlengkapan Tidur", 12, "Baik"),
                                              ("Kursi Lipat", "Ruang Aula", "Perabot", 40, "Rusak Ringan"),
                                              ("Kursi Roda", "Gudang", "Peralatan Kesehatan", 3, "Baik")]:
            await db.inventory.insert_one({"id": new_id(), "room_id": rooms[room], "category_id": icats[cat],
                                           "quantity": qty, "values": {f["Nama Barang"]: nama, f["Kondisi"]: kondisi},
                                           "created_by": admin["id"], "created_by_name": admin["full_name"],
                                           "created_at": now_utc(), "updated_at": now_utc()})

    if await db.donations.count_documents({}) == 0:
        await db.donations.insert_one({"id": new_id(), "donor_name": "Bapak Andi", "amount": 1_000_000, "date": today(),
                                       "note": "", "created_by": admin["id"], "created_by_name": admin["full_name"],
                                       "created_at": now_utc()})
    print("Seed selesai.")


if __name__ == "__main__":
    asyncio.run(main())
