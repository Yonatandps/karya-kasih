"""Idempotent startup bootstrap: master data, default roles/fields/rooms, and role migration.

Runs on every boot (preview and production). Only inserts into empty collections and only
migrates users that have no role_id yet, so it never overwrites user-made changes.
"""

import logging

from lib.auth import hash_password
from lib.db import db
from lib.helpers import new_id, now_utc

log = logging.getLogger(__name__)

OPTION_DEFAULTS = {
    "categories": ["Makanan", "Minuman", "Obat-obatan", "Perlengkapan Kebersihan", "Pakaian", "Perlengkapan Tidur",
                   "Peralatan Rumah Tangga", "Peralatan Kesehatan", "Lainnya"],
    "reasons": ["Kebutuhan penghuni panti", "Kebutuhan dapur", "Kebutuhan makan sehari-hari",
                "Kebutuhan operasional panti", "Perlengkapan kebersihan", "Barang rusak", "Barang kedaluwarsa",
                "Dibagikan kepada penghuni", "Lainnya"],
    "units": ["Pcs", "Dus", "Kg", "Gram", "Liter", "Botol", "Karung", "Paket", "Unit"],
    "inv_categories": ["Perabot", "Elektronik", "Peralatan Dapur", "Peralatan Kesehatan", "Perlengkapan Tidur",
                       "Peralatan Kebersihan", "Lainnya"],
    "room_categories": ["Ruang Umum", "Ruang Tidur", "Ruang Layanan", "Gudang"],
}

DEFAULT_ROLES = [
    ("Ketua", True, {}),
    ("Admin Data Oma & Karyawan", False, {"oma": 3, "pengurus": 3, "karyawan": 3, "laporan": 1}),
    ("Admin Barang & Inventaris", False, {"barang": 3, "inventaris": 3, "laporan": 1}),
    ("Admin Donasi", False, {"sumbangan": 3, "laporan": 1}),
]

STAFF_FIELDS = [
    ("Nama", "teks", [], True, True),
    ("Tanggal Lahir", "tanggal", [], False, False),
    ("Tanggal Masuk", "tanggal", [], False, False),
    ("Nama Orang Tua / Wali", "teks", [], False, False),
    ("No. HP", "telepon", [], False, False),
]
DEFAULT_FIELDS = {  # label, type, options, required, locked (title field)
    "oma": [
        ("Nama", "teks", [], True, True),
        ("Tanggal Lahir", "tanggal", [], False, False),
        ("Nama Keluarga / Wali", "teks", [], False, False),
        ("No. Telp Keluarga", "telepon", [], False, False),
        ("Status", "pilihan", ["Aktif", "Keluar", "Meninggal"], True, False),
    ],
    "pengurus": STAFF_FIELDS,
    "karyawan": STAFF_FIELDS,
    "inventaris": [
        ("Nama Barang", "teks", [], True, True),
        ("Kondisi", "pilihan", ["Baik", "Rusak Ringan", "Rusak Berat"], True, False),
        ("Merek / Tipe", "teks", [], False, False),
        ("Tanggal Pembelian", "tanggal", [], False, False),
        ("Catatan", "catatan", [], False, False),
    ],
}

DEFAULT_ROOMS = [("Gudang", "Gudang"), ("Dapur", "Ruang Layanan"), ("Ruang Tidur Oma", "Ruang Tidur"),
                 ("Ruang Aula", "Ruang Umum")]


async def _seed_options() -> None:
    for coll, names in OPTION_DEFAULTS.items():
        if await db[coll].count_documents({}) == 0:
            await db[coll].insert_many([{"id": new_id(), "name": n, "active": True, "order": i, "created_at": now_utc()}
                                        for i, n in enumerate(names)])


async def _seed_roles() -> str:
    if await db.roles.count_documents({}) == 0:
        await db.roles.insert_many([{"id": new_id(), "name": n, "is_ketua": k, "perms": p, "created_at": now_utc()}
                                    for n, k, p in DEFAULT_ROLES])
    ketua = await db.roles.find_one({"is_ketua": True})
    return ketua["id"]


async def _seed_fields() -> None:
    for entity, fields in DEFAULT_FIELDS.items():
        if await db.field_defs.count_documents({"entity": entity}) == 0:
            await db.field_defs.insert_many([
                {"id": new_id(), "entity": entity, "label": lb, "type": t, "options": list(opts), "required": req,
                 "locked": lock, "order": i, "created_at": now_utc()}
                for i, (lb, t, opts, req, lock) in enumerate(fields)])


async def _seed_rooms() -> None:
    if await db.rooms.count_documents({}) == 0:
        cats = {d["name"]: d["id"] async for d in db.room_categories.find({}, {"_id": 0})}
        await db.rooms.insert_many([{"id": new_id(), "name": n, "category_id": cats.get(c, ""), "note": "",
                                     "active": True, "created_at": now_utc()} for n, c in DEFAULT_ROOMS])


async def _migrate_users(ketua_id: str) -> None:
    # Old model had role: admin|petugas. Admin -> Ketua; Petugas -> no role + deactivated (Ketua re-assigns).
    async for u in db.users.find({"role_id": {"$exists": False}}, {"_id": 0}):
        if u.get("role") == "admin":
            upd = {"role_id": ketua_id}
        else:
            upd = {"role_id": None, "active": False}
            await db.sessions.delete_many({"user_id": u["id"]})
        await db.users.update_one({"id": u["id"]}, {"$set": upd, "$unset": {"role": ""}})
        log.info("migrated user %s -> %s", u.get("username"), upd)
    if await db.users.count_documents({}) == 0:
        await db.users.insert_one({"id": new_id(), "username": "admin", "full_name": "Ketua", "role_id": ketua_id,
                                   "active": True, "password_hash": hash_password("admin123"), "created_at": now_utc()})


async def _migrate_once() -> None:
    # v1: data-report feature — give the default "Admin Data Oma & Karyawan" role Laporan access once.
    if not await db.meta.find_one({"key": "laporan_oma_v1"}):
        await db.roles.update_one({"name": "Admin Data Oma & Karyawan", "perms.laporan": {"$in": [0, None]}},
                                  {"$set": {"perms.laporan": 1}})
        await db.roles.update_one({"name": "Admin Data Oma & Karyawan", "perms.laporan": {"$exists": False}},
                                  {"$set": {"perms.laporan": 1}})
        await db.meta.insert_one({"key": "laporan_oma_v1", "created_at": now_utc()})


async def bootstrap() -> None:
    await _seed_options()
    ketua_id = await _seed_roles()
    await _seed_fields()
    await _seed_rooms()
    await _migrate_users(ketua_id)
    await _migrate_once()
