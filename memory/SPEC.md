# Logistik Karya Kasih Jakarta — SPEC

Inventory + money-donation logbook for a nursing home. All UI in Bahasa Indonesia.

## Auth & roles
- Custom username + password (pbkdf2), server-side sessions in `sessions`, httpOnly cookie `kk_session`.
- Users have `role_id` -> `roles` {name, is_ketua, perms: {module: level}}. Levels: 0 none, 1 lihat, 2 boleh mengisi, 3 ubah & hapus (+ manage that module's categories/forms). Modules: barang, sumbangan, inventaris, oma, pengurus, karyawan, laporan (max 1).
- Ketua role (is_ketua) = full access, only role that manages users (/api/users) and roles (/api/roles). Must keep >=1 active Ketua. Perms re-read from DB on every request (lib/auth.py enrich_user, require(module, lvl), ketua_user).
- Default roles: Ketua; Admin Data Oma & Karyawan (oma/pengurus/karyawan 3); Admin Barang & Inventaris (barang 3, inventaris 3, laporan 1); Admin Donasi (sumbangan 3, laporan 1). Ketua can create custom roles.
- Startup bootstrap (lib/bootstrap.py, runs every boot incl. production, idempotent): seeds empty option lists, roles, default form fields, default rooms; migrates legacy users (role admin -> Ketua; petugas -> role_id null + inactive). Creates admin/admin123 Ketua only if users collection is empty.
- One-time migration flag in `meta` (key laporan_oma_v1) gave the default "Admin Data Oma & Karyawan" role laporan=1.
- Akun Saya (/akun): change own name + username (PUT /api/auth/me) and password (POST /api/auth/change-password, old password required).
- Seed accounts: see memory/test_credentials.md.

## Dynamic forms
- `field_defs` {entity: oma|pengurus|karyawan|inventaris, label, type: teks|catatan|tanggal|angka|telepon|pilihan, options, required, locked (title field, can't delete), order}. CRUD + move at /api/fields/{entity} (level 3 of the entity module).
- `people` {entity, values: {field_id: str}} at /api/people/{entity} (1 list, 2 create, 3 edit/delete). Values validated server-side (lib/fields.py).
- Inventaris: `rooms` {name, category_id (room_categories), note, active} /api/rooms; `inventory` {room_id, category_id (inv_categories), quantity int, values} /api/inventory. Option kinds inv_categories/room_categories managed at inventaris level 3; categories/units/reasons at barang level 3.

## Data (MongoDB, string uuid ids)
users, sessions, categories, units, reasons (option lists: id,name,active,order), items (name, name_lower unique, category_id, unit_id, stock, min_stock=5), incoming, outgoing (reason_id, other_note), donations (amount int Rupiah). Every record stores created_by, created_by_name, created_at.

## Stock rules
- Masuk adds stock; keluar subtracts via atomic conditional `$inc` (stock >= qty) -> 400 "Stok tidak mencukupi..." when insufficient.
- Editing/deleting records adjusts stock; any change that would make stock negative is rejected (400).
- Status: habis (0), menipis (<= min_stock), cukup.
- Reason named "Lainnya" requires other_note.

## API (all under /api)
auth/login, auth/logout, auth/me, today, options/{categories|units|reasons} (GET ?include_inactive, POST, PUT /{id}), users (GET/POST/PUT), items (GET, PUT/DELETE admin), incoming & outgoing (GET ?start&end&q&category_id&limit, POST, PUT/DELETE admin), donations (GET ?q&start&end, summary, POST, PUT/DELETE admin), dashboard, reports/{masuk|keluar|stok|sumbangan|oma|inventaris} (JSON) and /download?format=pdf|xlsx. Needs laporan>=1 plus the kind's module (masuk/keluar/stok->barang, sumbangan, oma, inventaris). oma accepts ?status= (value of the "Status" pilihan field), inventaris accepts ?room_id= (all rooms grouped/sorted by room otherwise). Columns follow the custom form fields.

## Seed (backend/seed.py, idempotent)
9 categories, 9 reasons, 9 units; 6 sample items (Beras 50 Kg, Minyak Goreng 20 Liter, Sabun Mandi 35 Pcs, Susu Lansia 3 Dus, Popok Dewasa 3 Paket, Vitamin C 0 Botol) each with one masuk and one keluar this month; 3 donations today (Rp4.000.000 total).

## Frontend routes
/login, / (Beranda, content filtered by perms), /barang-masuk, /barang-keluar, /stok, /inventaris, /sumbangan, /data-oma, /data-pengurus, /data-karyawan (?tambah=1 opens add form), /riwayat?tab=masuk|keluar|sumbangan, /laporan, /akun, /pengaturan (kategori/keterangan/satuan for barang 3; peran & pengguna for Ketua), /menu (mobile "Lainnya"). Nav items shown per perms (components/AppLayout.tsx NAV).
