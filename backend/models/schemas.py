"""Pydantic models — mirrored by hand in frontend/src/lib/types.ts. Keep both in sync."""

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

DATE_PATTERN = r"^\d{4}-\d{2}-\d{2}$"
Role = Literal["admin", "petugas"]
StockStatus = Literal["cukup", "menipis", "habis"]


# ---------- Auth / users ----------
class LoginIn(BaseModel):
    username: str
    password: str


class UserOut(BaseModel):
    id: str
    username: str
    full_name: str
    role: Role
    active: bool


class UserAdminOut(UserOut):
    last_login_at: Optional[datetime] = None
    record_count: int = 0


class MeUpdate(BaseModel):
    full_name: str = Field(min_length=1, max_length=80)
    username: Optional[str] = Field(default=None, max_length=40)


class PasswordChange(BaseModel):
    old_password: str
    new_password: str = Field(min_length=4, max_length=100)


class UserCreate(BaseModel):
    username: str = Field(min_length=3, max_length=40)
    full_name: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=4, max_length=100)
    role: Role = "petugas"


class UserUpdate(BaseModel):
    username: Optional[str] = Field(default=None, max_length=40)
    full_name: str = Field(min_length=1, max_length=80)
    role: Role
    active: bool
    password: Optional[str] = None


# ---------- Options (kategori, satuan, keterangan) ----------
class OptionOut(BaseModel):
    id: str
    name: str
    active: bool


class OptionCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)


class OptionUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    active: bool


# ---------- Items ----------
class ItemOut(BaseModel):
    id: str
    name: str
    category_id: str
    category_name: str
    unit_id: str
    unit_name: str
    stock: float
    min_stock: float
    status: StockStatus
    updated_at: datetime


class ItemUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    category_id: str
    unit_id: str
    min_stock: float = Field(ge=0)


class NewItemIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    category_id: str
    unit_id: str


# ---------- Barang masuk ----------
class IncomingCreate(BaseModel):
    item_id: Optional[str] = None
    new_item: Optional[NewItemIn] = None
    quantity: float = Field(gt=0)
    date: str = Field(pattern=DATE_PATTERN)
    giver: str = ""
    note: str = ""


class IncomingUpdate(BaseModel):
    quantity: float = Field(gt=0)
    date: str = Field(pattern=DATE_PATTERN)
    giver: str = ""
    note: str = ""


class IncomingOut(BaseModel):
    id: str
    item_id: str
    item_name: str
    category_name: str
    unit_name: str
    quantity: float
    date: str
    giver: str
    note: str
    created_by_name: str
    created_at: datetime


# ---------- Barang keluar ----------
class OutgoingCreate(BaseModel):
    item_id: str
    quantity: float = Field(gt=0)
    date: str = Field(pattern=DATE_PATTERN)
    reason_id: str
    other_note: str = ""


class OutgoingUpdate(BaseModel):
    quantity: float = Field(gt=0)
    date: str = Field(pattern=DATE_PATTERN)
    reason_id: str
    other_note: str = ""


class OutgoingOut(BaseModel):
    id: str
    item_id: str
    item_name: str
    category_name: str
    unit_name: str
    quantity: float
    date: str
    reason_id: str
    reason_name: str
    other_note: str
    created_by_name: str
    created_at: datetime


# ---------- Sumbangan ----------
class DonationCreate(BaseModel):
    donor_name: str = Field(min_length=1, max_length=100)
    amount: int = Field(gt=0)
    date: str = Field(pattern=DATE_PATTERN)
    note: str = ""


class DonationOut(BaseModel):
    id: str
    donor_name: str
    amount: int
    date: str
    note: str
    created_by_name: str
    created_at: datetime


class DonationSummary(BaseModel):
    today: int
    month: int
    total: int


# ---------- Beranda ----------
class TodayOut(BaseModel):
    date: str


class DashboardOut(BaseModel):
    today: str
    item_types: int
    incoming_month: int
    outgoing_month: int
    donation_month: int
    recent_incoming: list[IncomingOut]
    recent_outgoing: list[OutgoingOut]
    recent_donations: list[DonationOut]
    low_stock: list[ItemOut]


# ---------- Laporan ----------
class ReportOut(BaseModel):
    title: str
    period: str
    headers: list[str]
    rows: list[list[str]]
    summary: str
