// Hand-written mirrors of backend/models/schemas.py — keep in sync with the Pydantic models.

export type Module = "barang" | "sumbangan" | "inventaris" | "oma" | "pengurus" | "karyawan" | "laporan";
export type Perms = Partial<Record<Module, number>>;
export type StockStatus = "cukup" | "menipis" | "habis";
export type OptionKind = "categories" | "units" | "reasons" | "inv_categories" | "room_categories";

export interface User {
  id: string;
  username: string;
  full_name: string;
  role_id: string | null;
  role_name: string;
  is_ketua: boolean;
  perms: Perms;
  active: boolean;
}

export interface UserAdmin extends User {
  last_login_at: string | null;
  record_count: number;
}

export interface MeUpdate {
  full_name: string;
  username?: string | null;
}

export interface PasswordChange {
  old_password: string;
  new_password: string;
}

export interface UserCreate {
  username: string;
  full_name: string;
  password: string;
  role_id: string;
}

export interface UserUpdate {
  username?: string | null;
  full_name: string;
  role_id: string | null;
  active: boolean;
  password?: string | null;
}

export interface OptionItem {
  id: string;
  name: string;
  active: boolean;
}

export interface Item {
  id: string;
  name: string;
  category_id: string;
  category_name: string;
  unit_id: string;
  unit_name: string;
  stock: number;
  min_stock: number;
  status: StockStatus;
  updated_at: string;
}

export interface ItemUpdate {
  name: string;
  category_id: string;
  unit_id: string;
  min_stock: number;
}

export interface NewItemIn {
  name: string;
  category_id: string;
  unit_id: string;
}

export interface IncomingCreate {
  item_id?: string | null;
  new_item?: NewItemIn | null;
  quantity: number;
  date: string;
  giver: string;
  note: string;
}

export interface IncomingUpdate {
  quantity: number;
  date: string;
  giver: string;
  note: string;
}

export interface Incoming {
  id: string;
  item_id: string;
  item_name: string;
  category_name: string;
  unit_name: string;
  quantity: number;
  date: string;
  giver: string;
  note: string;
  created_by_name: string;
  created_at: string;
}

export interface OutgoingCreate {
  item_id: string;
  quantity: number;
  date: string;
  reason_id: string;
  other_note: string;
}

export type OutgoingUpdate = Omit<OutgoingCreate, "item_id">;

export interface Outgoing {
  id: string;
  item_id: string;
  item_name: string;
  category_name: string;
  unit_name: string;
  quantity: number;
  date: string;
  reason_id: string;
  reason_name: string;
  other_note: string;
  created_by_name: string;
  created_at: string;
}

export interface DonationCreate {
  donor_name: string;
  amount: number;
  date: string;
  note: string;
}

export interface Donation {
  id: string;
  donor_name: string;
  amount: number;
  date: string;
  note: string;
  created_by_name: string;
  created_at: string;
}

export interface DonationSummary {
  today: number;
  month: number;
  total: number;
}

export interface TodayOut {
  date: string;
}

export interface Dashboard {
  today: string;
  item_types: number;
  incoming_month: number;
  outgoing_month: number;
  donation_month: number;
  recent_incoming: Incoming[];
  recent_outgoing: Outgoing[];
  recent_donations: Donation[];
  low_stock: Item[];
  oma_count: number;
  pengurus_count: number;
  karyawan_count: number;
  inventory_count: number;
  room_count: number;
}

export type ReportKind = "masuk" | "keluar" | "stok" | "sumbangan" | "oma" | "inventaris";

export interface Report {
  title: string;
  period: string;
  headers: string[];
  rows: string[][];
  summary: string;
}

// ---------- Peran & akses ----------
export interface RoleIn {
  name: string;
  perms: Perms;
}

export interface RoleOut {
  id: string;
  name: string;
  is_ketua: boolean;
  perms: Perms;
  user_count: number;
}

// ---------- Formulir dinamis ----------
export type FieldType = "teks" | "catatan" | "tanggal" | "angka" | "telepon" | "pilihan";
export type Entity = "oma" | "pengurus" | "karyawan" | "inventaris";

export interface FieldDefIn {
  label: string;
  type: FieldType;
  options: string[];
  required: boolean;
}

export interface FieldDef extends FieldDefIn {
  id: string;
  entity: Entity;
  locked: boolean;
  order: number;
}

export interface PersonIn {
  values: Record<string, string>;
}

export interface Person {
  id: string;
  entity: Entity;
  values: Record<string, string>;
  created_by_name: string;
  created_at: string;
  updated_at: string;
}

// ---------- Inventaris ----------
export interface RoomIn {
  name: string;
  category_id: string;
  note: string;
  active: boolean;
}

export interface Room extends RoomIn {
  id: string;
  category_name: string;
  item_count: number;
  total_quantity: number;
}

export interface InventoryIn {
  room_id: string;
  category_id: string;
  quantity: number;
  values: Record<string, string>;
}

export interface InventoryItem extends InventoryIn {
  id: string;
  room_name: string;
  category_name: string;
  created_by_name: string;
  updated_at: string;
}
