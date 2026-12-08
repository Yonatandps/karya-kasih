"""Laporan: pratinjau JSON, unduh PDF, unduh Excel (khusus Admin)."""

import io
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from lib.auth import ensure_level, require
from lib.db import db
from lib.fields import field_defs
from lib.helpers import (fmt_date, fmt_qty, fmt_rupiah, item_map, option_map, record_filter,
                         to_item_out, today)
from models.schemas import ReportOut

router = APIRouter()
Kind = Literal["masuk", "keluar", "stok", "sumbangan", "oma", "inventaris"]
KIND_MODULE = {"masuk": "barang", "keluar": "barang", "stok": "barang", "sumbangan": "sumbangan",
               "oma": "oma", "inventaris": "inventaris"}
STATUS_LABEL = {"cukup": "Cukup", "menipis": "Menipis", "habis": "Habis"}


def _cell(d: dict, v: str) -> str:
    return fmt_date(v) if v and d["type"] == "tanggal" else (v or "-")


async def oma_report(status: Optional[str]) -> ReportOut:
    defs = await field_defs("oma")
    title_id = next((d["id"] for d in defs if d.get("locked")), defs[0]["id"] if defs else "")
    status_def = next((d for d in defs if d["label"].strip().lower() == "status"), None)
    docs = await db.people.find({"entity": "oma"}, {"_id": 0}).to_list(10000)
    if status and status_def:
        docs = [d for d in docs if d.get("values", {}).get(status_def["id"]) == status]
    docs.sort(key=lambda d: str(d.get("values", {}).get(title_id, "")).lower())
    rows = [[str(n)] + [_cell(f, p.get("values", {}).get(f["id"], "")) for f in defs] for n, p in enumerate(docs, 1)]
    summary = f"{len(docs)} data oma."
    if status_def and not status:
        counts = {o: sum(1 for p in docs if p.get("values", {}).get(status_def["id"]) == o) for o in status_def["options"]}
        summary += " " + ", ".join(f"{k}: {v}" for k, v in counts.items()) + "."
    return ReportOut(title="Laporan Data Oma", period=(f"Status: {status}" if status else "Semua status") + f" · per {fmt_date(today())}",
                     headers=["No"] + [f["label"] for f in defs], rows=rows, summary=summary)


async def inventory_report(room_id: Optional[str]) -> ReportOut:
    defs = await field_defs("inventaris")
    title_def = next((d for d in defs if d.get("locked")), defs[0] if defs else None)
    extra = [d for d in defs if d is not title_def]
    rooms, cats = await option_map("rooms"), await option_map("inv_categories")
    docs = await db.inventory.find({"room_id": room_id} if room_id else {}, {"_id": 0}).to_list(10000)
    tid = title_def["id"] if title_def else ""
    docs.sort(key=lambda d: (rooms.get(d["room_id"], "").lower(), str(d.get("values", {}).get(tid, "")).lower()))
    rows = [[str(n), rooms.get(d["room_id"], "-"), d.get("values", {}).get(tid, "-") or "-", cats.get(d["category_id"], "-"),
             str(d["quantity"])] + [_cell(f, d.get("values", {}).get(f["id"], "")) for f in extra]
            for n, d in enumerate(docs, 1)]
    per_room: dict[str, list[int]] = {}
    for d in docs:
        r = per_room.setdefault(rooms.get(d["room_id"], "-"), [0, 0])
        r[0] += 1
        r[1] += d["quantity"]
    summary = f"{len(docs)} barang inventaris, total {sum(d['quantity'] for d in docs)} buah."
    if not room_id and per_room:
        summary += " " + "; ".join(f"{k}: {v[0]} barang ({v[1]} buah)" for k, v in per_room.items()) + "."
    return ReportOut(title="Laporan Inventaris" + (f" — {rooms.get(room_id, '')}" if room_id else " per Ruangan"),
                     period=("Semua ruangan" if not room_id else "1 ruangan") + f" · per {fmt_date(today())}",
                     headers=["No", "Ruangan", title_def["label"] if title_def else "Nama Barang", "Kategori", "Jumlah"]
                     + [f["label"] for f in extra],
                     rows=rows, summary=summary)


async def build_report(kind: str, start: Optional[str], end: Optional[str], room_id: Optional[str] = None,
                       status: Optional[str] = None) -> ReportOut:
    if kind == "oma":
        return await oma_report(status)
    if kind == "inventaris":
        return await inventory_report(room_id)
    if start and end:
        period = f"{fmt_date(start)} s.d. {fmt_date(end)}"
    elif start:
        period = f"Sejak {fmt_date(start)}"
    elif end:
        period = f"Sampai {fmt_date(end)}"
    else:
        period = "Semua tanggal"
    items, cats, units = await item_map(), await option_map("categories"), await option_map("units")

    if kind == "stok":
        rows = sorted((to_item_out(i, cats, units) for i in items.values()), key=lambda r: r["name"].lower())
        return ReportOut(
            title="Laporan Stok Barang", period=f"Per {fmt_date(today())}",
            headers=["No", "Nama Barang", "Kategori", "Stok", "Satuan", "Keadaan"],
            rows=[[str(n), r["name"], r["category_name"], fmt_qty(r["stock"]), r["unit_name"], STATUS_LABEL[r["status"]]]
                  for n, r in enumerate(rows, 1)],
            summary=f"{len(rows)} jenis barang tercatat.")

    if kind == "sumbangan":
        flt = await record_filter(start, end, None, None)
        docs = await db.donations.find(flt, {"_id": 0}).sort("date", 1).to_list(10000)
        total = sum(d["amount"] for d in docs)
        return ReportOut(
            title="Laporan Sumbangan Uang", period=period,
            headers=["No", "Tanggal", "Nama Penyumbang", "Jumlah", "Catatan", "Dicatat Oleh"],
            rows=[[str(n), fmt_date(d["date"]), d["donor_name"], fmt_rupiah(d["amount"]), d.get("note", ""), d["created_by_name"]]
                  for n, d in enumerate(docs, 1)],
            summary=f"{len(docs)} catatan sumbangan. Total: {fmt_rupiah(total)}.")

    coll = "incoming" if kind == "masuk" else "outgoing"
    flt = await record_filter(start, end, None, None)
    docs = await db[coll].find(flt, {"_id": 0}).sort("date", 1).to_list(10000)

    def bits(d: dict) -> tuple[str, str, str]:
        it = items.get(d["item_id"], {})
        return it.get("name", "-"), cats.get(it.get("category_id", ""), "-"), units.get(it.get("unit_id", ""), "-")

    if kind == "masuk":
        rows = []
        for n, d in enumerate(docs, 1):
            name, cat, unit = bits(d)
            rows.append([str(n), fmt_date(d["date"]), name, cat, f"{fmt_qty(d['quantity'])} {unit}",
                         d.get("giver", "") or "-", d["created_by_name"]])
        return ReportOut(title="Laporan Barang Masuk", period=period,
                         headers=["No", "Tanggal", "Nama Barang", "Kategori", "Jumlah", "Pemberi", "Dicatat Oleh"],
                         rows=rows, summary=f"{len(docs)} catatan barang masuk.")

    reasons = await option_map("reasons")
    rows = []
    for n, d in enumerate(docs, 1):
        name, cat, unit = bits(d)
        reason = reasons.get(d["reason_id"], "-")
        if d.get("other_note"):
            reason = f"{reason} ({d['other_note']})"
        rows.append([str(n), fmt_date(d["date"]), name, cat, f"{fmt_qty(d['quantity'])} {unit}", reason, d["created_by_name"]])
    return ReportOut(title="Laporan Barang Keluar", period=period,
                     headers=["No", "Tanggal", "Nama Barang", "Kategori", "Jumlah", "Keterangan", "Dicatat Oleh"],
                     rows=rows, summary=f"{len(docs)} catatan barang keluar.")


@router.get("/reports/{kind}", response_model=ReportOut)
async def report_preview(kind: Kind, start: Optional[str] = None, end: Optional[str] = None,
                         room_id: Optional[str] = None, status: Optional[str] = None,
                         user: dict = Depends(require("laporan", 1))):
    ensure_level(user, KIND_MODULE[kind], 1)
    return await build_report(kind, start, end, room_id, status)


def _pdf(rep: ReportOut) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=landscape(A4), leftMargin=14 * mm, rightMargin=14 * mm,
                            topMargin=14 * mm, bottomMargin=14 * mm, title=rep.title)
    styles = getSampleStyleSheet()
    cell = styles["BodyText"]
    cell.fontSize = 10
    cell.leading = 13
    head = [Paragraph(f"<b>{h}</b>", cell) for h in rep.headers]
    body = [[Paragraph(c.replace("&", "&amp;").replace("<", "&lt;"), cell) for c in r] for r in rep.rows]
    if not body:
        body = [[Paragraph("Tidak ada data.", cell)] + [""] * (len(rep.headers) - 1)]
    widths = [12 * mm] + [None] * (len(rep.headers) - 1)
    table = Table([head] + body, repeatRows=1, colWidths=widths)
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E8F5E9")),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#B9CBBF")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F4F7F5")]),
    ]))
    story = [
        Paragraph("<b>LOGISTIK KARYA KASIH JAKARTA</b>", styles["Title"]),
        Paragraph(f"<b>{rep.title}</b> &mdash; {rep.period}", styles["Heading3"]),
        Spacer(1, 4 * mm), table, Spacer(1, 4 * mm),
        Paragraph(rep.summary, styles["BodyText"]),
    ]
    doc.build(story)
    return buf.getvalue()


def _xlsx(rep: ReportOut) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = rep.title[:30]
    ws.append(["LOGISTIK KARYA KASIH JAKARTA"])
    ws.append([f"{rep.title} — {rep.period}"])
    ws.append([])
    ws.append(rep.headers)
    for r in rep.rows:
        ws.append(r)
    ws.append([])
    ws.append([rep.summary])
    ws["A1"].font = Font(bold=True, size=14)
    ws["A2"].font = Font(bold=True)
    for c in ws[4]:
        c.font = Font(bold=True)
        c.fill = PatternFill("solid", fgColor="E8F5E9")
        c.alignment = Alignment(vertical="center")
    for idx, h in enumerate(rep.headers):
        longest = max([len(h)] + [len(r[idx]) for r in rep.rows]) if rep.rows else len(h)
        ws.column_dimensions[get_column_letter(idx + 1)].width = min(max(8, longest + 2), 50)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


@router.get("/reports/{kind}/download")
async def report_download(kind: Kind, format: Literal["pdf", "xlsx"] = "pdf", start: Optional[str] = None,
                          end: Optional[str] = None, room_id: Optional[str] = None, status: Optional[str] = None,
                          user: dict = Depends(require("laporan", 1))):
    ensure_level(user, KIND_MODULE[kind], 1)
    rep = await build_report(kind, start, end, room_id, status)
    filename = f"laporan-{kind}-{today()}.{format}"
    if format == "pdf":
        data, media = _pdf(rep), "application/pdf"
    elif format == "xlsx":
        data, media = _xlsx(rep), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    else:
        raise HTTPException(status_code=400, detail="Format tidak dikenal.")
    return StreamingResponse(io.BytesIO(data), media_type=media,
                             headers={"Content-Disposition": f'attachment; filename="{filename}"'})
