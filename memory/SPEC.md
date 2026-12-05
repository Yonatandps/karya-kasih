# Logistik Karya Kasih Jakarta — SPEC

Inventory + money-donation logbook for a nursing home. All UI in Bahasa Indonesia.

## Auth
- Custom username + password (pbkdf2), server-side sessions in `sessions` collection, httpOnly cookie `kk_session`.
- Roles: `admin` (everything) and `petugas` (record masuk/keluar/sumbangan, view stok & riwayat).
- Admin-only: edit/delete records (Riwayat), edit/delete items (Stok), Laporan (/laporan, /api/reports/*), Pengaturan (/pengaturan: kategori, keterangan, satuan, pengguna).
- Seed accounts: see memory/test_credentials.md.
- Akun Saya (/akun, all users): change own full name + username (PUT /api/auth/me {full_name, username?}) and password (POST /api/auth/change-password, requires old password; signs out other devices).
- Admin Pengaturan → Pengguna: add, edit (username/name/role/active/reset password), delete (DELETE /api/users/{id}; not self; must keep >=1 active admin). List shows last_login_at + record_count. Deleted users' records keep created_by_name.

## Data (MongoDB, string uuid ids)
users, sessions, categories, units, reasons (option lists: id,name,active,order), items (name, name_lower unique, category_id, unit_id, stock, min_stock=5), incoming, outgoing (reason_id, other_note), donations (amount int Rupiah). Every record stores created_by, created_by_name, created_at.

## Stock rules
- Masuk adds stock; keluar subtracts via atomic conditional `$inc` (stock >= qty) -> 400 "Stok tidak mencukupi..." when insufficient.
- Editing/deleting records adjusts stock; any change that would make stock negative is rejected (400).
- Status: habis (0), menipis (<= min_stock), cukup.
- Reason named "Lainnya" requires other_note.

## API (all under /api)
auth/login, auth/logout, auth/me, today, options/{categories|units|reasons} (GET ?include_inactive, POST, PUT /{id}), users (GET/POST/PUT), items (GET, PUT/DELETE admin), incoming & outgoing (GET ?start&end&q&category_id&limit, POST, PUT/DELETE admin), donations (GET ?q&start&end, summary, POST, PUT/DELETE admin), dashboard, reports/{masuk|keluar|stok|sumbangan} (JSON) and /download?format=pdf|xlsx.

## Seed (backend/seed.py, idempotent)
9 categories, 9 reasons, 9 units; 6 sample items (Beras 50 Kg, Minyak Goreng 20 Liter, Sabun Mandi 35 Pcs, Susu Lansia 3 Dus, Popok Dewasa 3 Paket, Vitamin C 0 Botol) each with one masuk and one keluar this month; 3 donations today (Rp4.000.000 total).

## Frontend routes
/login, / (Beranda), /barang-masuk, /barang-keluar, /stok, /sumbangan, /riwayat?tab=masuk|keluar|sumbangan, /laporan, /pengaturan, /menu (mobile "Lainnya").
