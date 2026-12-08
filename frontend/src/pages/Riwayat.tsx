import { useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Eye, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  ConfirmDialog, EmptyState, Field, NativeSelect, PageHeader, Panel, Restricted, btnPrimary, btnSecondary, inputCls,
} from "@/components/common";
import { DonationRow, IncomingRow, OutgoingRow } from "@/components/RecordRows";
import { ReasonChips, isOther } from "@/pages/BarangKeluar";
import { RupiahInput } from "@/pages/Sumbangan";
import { apiDelete, apiGet, apiPut } from "@/lib/api";
import { buildQuery, errorMessage, formatDate, formatDateTime, formatQty, formatRupiah, parseQty } from "@/lib/format";
import { can, refreshRecords, useOptions, useUser } from "@/lib/queries";
import { cn } from "@/lib/utils";
import type { Donation, DonationCreate, Incoming, IncomingUpdate, Outgoing, OutgoingUpdate } from "@/lib/types";

type Tab = "masuk" | "keluar" | "sumbangan";
type Rec = { kind: "masuk"; r: Incoming } | { kind: "keluar"; r: Outgoing } | { kind: "sumbangan"; r: Donation };

const TABS: { key: Tab; label: string }[] = [
  { key: "masuk", label: "Catatan Barang Masuk" },
  { key: "keluar", label: "Catatan Barang Keluar" },
  { key: "sumbangan", label: "Catatan Sumbangan" },
];

const ENDPOINT: Record<Tab, string> = { masuk: "/incoming", keluar: "/outgoing", sumbangan: "/donations" };
const errBox = "rounded-xl bg-[#FEE2E2] px-4 py-3 text-base text-[#991B1B]";
const taCls = "min-h-20 rounded-xl bg-white px-4 py-3 text-base md:text-base";

function detailRows(rec: Rec): [string, string][] {
  if (rec.kind === "masuk") {
    const r = rec.r;
    return [["Nama Barang", r.item_name], ["Kategori", r.category_name], ["Jumlah", `${formatQty(r.quantity)} ${r.unit_name}`],
      ["Tanggal Diterima", formatDate(r.date)], ["Pemberi / Sumber", r.giver || "-"], ["Catatan", r.note || "-"],
      ["Dicatat Oleh", r.created_by_name], ["Waktu Pencatatan", formatDateTime(r.created_at)]];
  }
  if (rec.kind === "keluar") {
    const r = rec.r;
    return [["Nama Barang", r.item_name], ["Kategori", r.category_name], ["Jumlah", `${formatQty(r.quantity)} ${r.unit_name}`],
      ["Tanggal Keluar", formatDate(r.date)], ["Keterangan", r.reason_name], ["Penjelasan", r.other_note || "-"],
      ["Dicatat Oleh", r.created_by_name], ["Waktu Pencatatan", formatDateTime(r.created_at)]];
  }
  const r = rec.r;
  return [["Nama Penyumbang", r.donor_name], ["Jumlah", formatRupiah(r.amount)], ["Tanggal Menerima", formatDate(r.date)],
    ["Catatan", r.note || "-"], ["Dicatat Oleh", r.created_by_name], ["Waktu Pencatatan", formatDateTime(r.created_at)]];
}

function Shell({ title, children, footer, onClose, testid }: { title: string; children: ReactNode; footer: ReactNode; onClose: () => void; testid: string }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg" data-testid={testid}>
        <DialogHeader><DialogTitle className="text-xl">{title}</DialogTitle></DialogHeader>
        <div className="flex flex-col gap-4">{children}</div>
        <DialogFooter className="gap-3">{footer}</DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DetailDialog({ rec, onClose }: { rec: Rec; onClose: () => void }) {
  return (
    <Shell title="Detail Catatan" onClose={onClose} testid="detail-dialog"
      footer={<Button className={btnSecondary} onClick={onClose} data-testid="detail-close-button">Tutup</Button>}>
      <dl className="flex flex-col divide-y divide-[#E3EBE6]">
        {detailRows(rec).map(([k, v]) => (
          <div key={k} className="flex flex-col gap-0.5 py-2 sm:flex-row sm:justify-between sm:gap-4">
            <dt className="text-sm text-[#4A6154]">{k}</dt>
            <dd className="text-base font-semibold sm:text-right">{v}</dd>
          </div>
        ))}
      </dl>
    </Shell>
  );
}

function EditDialog({ rec, onClose }: { rec: Rec; onClose: () => void }) {
  const qc = useQueryClient();
  const reasons = useOptions("reasons", true);
  const [qty, setQty] = useState(rec.kind === "sumbangan" ? "" : String(rec.r.quantity).replace(".", ","));
  const [date, setDate] = useState(rec.r.date);
  const [giver, setGiver] = useState(rec.kind === "masuk" ? rec.r.giver : "");
  const [note, setNote] = useState(rec.kind === "masuk" || rec.kind === "sumbangan" ? rec.r.note : "");
  const [reasonId, setReasonId] = useState(rec.kind === "keluar" ? rec.r.reason_id : "");
  const [otherNote, setOtherNote] = useState(rec.kind === "keluar" ? rec.r.other_note : "");
  const [donor, setDonor] = useState(rec.kind === "sumbangan" ? rec.r.donor_name : "");
  const [amount, setAmount] = useState(rec.kind === "sumbangan" ? String(rec.r.amount) : "");
  const [error, setError] = useState("");

  const save = useMutation({
    mutationFn: (body: IncomingUpdate | OutgoingUpdate | DonationCreate) => apiPut(`${ENDPOINT[rec.kind]}/${rec.r.id}`, body),
    onSuccess: () => { refreshRecords(qc); toast.success("Perubahan berhasil disimpan."); onClose(); },
    onError: (e) => setError(errorMessage(e)),
  });

  const reasonList = (reasons.data ?? []).filter((r) => r.active || r.id === reasonId);
  const reason = reasonList.find((r) => r.id === reasonId);

  const submit = () => {
    setError("");
    if (!date) return setError("Mohon isi tanggal.");
    if (rec.kind === "sumbangan") {
      if (!donor.trim()) return setError("Mohon isi nama penyumbang.");
      if (!(Number(amount) > 0)) return setError("Mohon isi jumlah sumbangan.");
      return save.mutate({ donor_name: donor.trim(), amount: Number(amount), date, note });
    }
    const quantity = parseQty(qty);
    if (!(quantity > 0)) return setError("Mohon isi jumlah barang dengan angka lebih dari 0.");
    if (rec.kind === "masuk") return save.mutate({ quantity, date, giver, note });
    if (!reason) return setError("Mohon pilih keterangan.");
    if (isOther(reason.name) && !otherNote.trim()) return setError("Mohon isi penjelasan untuk keterangan \"Lainnya\".");
    save.mutate({ quantity, date, reason_id: reasonId, other_note: isOther(reason.name) ? otherNote : "" });
  };

  return (
    <Shell title="Ubah Catatan" onClose={onClose} testid="edit-record-dialog"
      footer={<>
        <Button className={btnSecondary} onClick={onClose} data-testid="edit-record-cancel-button">Batal</Button>
        <Button className={btnPrimary} onClick={submit} disabled={save.isPending} data-testid="edit-record-save-button">
          {save.isPending ? "Menyimpan..." : "Simpan Perubahan"}
        </Button>
      </>}>
      {rec.kind !== "sumbangan" && (
        <>
          <p className="rounded-xl bg-[#F4F7F5] px-4 py-3 text-base font-semibold">{rec.r.item_name}</p>
          <Field label={`Jumlah (${rec.r.unit_name})`}>
            <Input className={inputCls} inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} data-testid="edit-record-quantity-input" />
          </Field>
        </>
      )}
      {rec.kind === "sumbangan" && (
        <>
          <Field label="Nama Penyumbang"><Input className={inputCls} value={donor} onChange={(e) => setDonor(e.target.value)} data-testid="edit-record-donor-input" /></Field>
          <Field label="Jumlah Sumbangan"><RupiahInput value={amount} onChange={setAmount} testid="edit-record-amount-input" /></Field>
        </>
      )}
      <Field label="Tanggal"><Input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} data-testid="edit-record-date-input" /></Field>
      {rec.kind === "masuk" && (
        <Field label="Pemberi / Sumber" hint="(boleh dikosongkan)"><Input className={inputCls} value={giver} onChange={(e) => setGiver(e.target.value)} data-testid="edit-record-giver-input" /></Field>
      )}
      {rec.kind === "keluar" && (
        <>
          <Field label="Keterangan"><ReasonChips reasons={reasonList} value={reasonId} onChange={setReasonId} /></Field>
          {reason && isOther(reason.name) && (
            <Field label="Penjelasan Lainnya"><Textarea className={taCls} value={otherNote} onChange={(e) => setOtherNote(e.target.value)} data-testid="edit-record-other-note-input" /></Field>
          )}
        </>
      )}
      {rec.kind !== "keluar" && (
        <Field label="Catatan" hint="(boleh dikosongkan)"><Textarea className={taCls} value={note} onChange={(e) => setNote(e.target.value)} data-testid="edit-record-note-input" /></Field>
      )}
      {error && <p className={errBox} data-testid="edit-record-error">{error}</p>}
    </Shell>
  );
}

export default function Riwayat() {
  const user = useUser();
  const tabs = TABS.filter((t) => can(user, t.key === "sumbangan" ? "sumbangan" : "barang"));
  const qc = useQueryClient();
  const cats = useOptions("categories", true);
  const [params, setParams] = useSearchParams();
  const tab = (tabs.find((t) => t.key === params.get("tab")) ?? tabs[0] ?? TABS[0]).key;
  const canEdit = can(user, tab === "sumbangan" ? "sumbangan" : "barang", 3);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [detail, setDetail] = useState<Rec | null>(null);
  const [editing, setEditing] = useState<Rec | null>(null);
  const [deleting, setDeleting] = useState<Rec | null>(null);

  const qs = buildQuery({ start, end, q: q.trim(), category_id: tab === "sumbangan" ? undefined : cat });
  const queryKey = tab === "masuk" ? "incoming" : tab === "keluar" ? "outgoing" : "donations";
  const list = useQuery({
    queryKey: [queryKey, "history", qs],
    queryFn: () => apiGet<(Incoming | Outgoing | Donation)[]>(`${ENDPOINT[tab]}${qs}`),
    enabled: tabs.length > 0,
  });
  const records: Rec[] = list.isError ? [] : (list.data ?? []).map((r) => ({ kind: tab, r }) as Rec);

  const remove = useMutation({
    mutationFn: (rec: Rec) => apiDelete(`${ENDPOINT[rec.kind]}/${rec.r.id}`),
    onSuccess: () => { refreshRecords(qc); toast.success("Catatan berhasil dihapus."); setDeleting(null); },
    onError: (e) => { setDeleting(null); toast.error(errorMessage(e)); },
  });

  const actions = (rec: Rec) => (
    <>
      <Button className={`${btnSecondary} h-11 px-4`} onClick={() => setDetail(rec)} data-testid={`record-detail-${rec.r.id}`}>
        <Eye className="size-5" /> Detail
      </Button>
      {canEdit && (
        <>
          <Button className={`${btnSecondary} h-11 px-4`} onClick={() => setEditing(rec)} data-testid={`record-edit-${rec.r.id}`}>
            <Pencil className="size-5" /> Ubah
          </Button>
          <Button className="h-11 rounded-xl border border-[#F3B4B4] bg-white px-4 text-base font-semibold text-[#B91C1C] hover:bg-[#FEE2E2]" onClick={() => setDeleting(rec)} data-testid={`record-delete-${rec.r.id}`}>
            <Trash2 className="size-5" /> Hapus
          </Button>
        </>
      )}
    </>
  );

  const resetFilters = () => { setStart(""); setEnd(""); setQ(""); setCat(""); };

  return (
    <Restricted allowed={tabs.length > 0}>
      <PageHeader title="Riwayat" subtitle="Semua catatan barang dan sumbangan." />
      <div className={cn("mb-5 grid gap-2", tabs.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2")} data-testid="history-tabs">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setParams({ tab: t.key })}
            data-testid={`history-tab-${t.key}`}
            className={cn(
              "min-h-14 rounded-xl border-2 px-4 text-base font-bold transition-colors duration-150",
              tab === t.key ? "border-[#2E7D5B] bg-[#2E7D5B] text-white" : "border-[#D8E2DC] bg-white text-[#14261C] hover:border-[#2E7D5B]",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <Panel className="mb-5">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Field label="Dari Tanggal"><Input type="date" className={inputCls} value={start} onChange={(e) => setStart(e.target.value)} data-testid="history-start-date-input" /></Field>
          <Field label="Sampai Tanggal"><Input type="date" className={inputCls} value={end} onChange={(e) => setEnd(e.target.value)} data-testid="history-end-date-input" /></Field>
          <Field label={tab === "sumbangan" ? "Nama Penyumbang" : "Nama Barang"}>
            <Input className={inputCls} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ketik untuk mencari" data-testid="history-search-input" />
          </Field>
          {tab !== "sumbangan" && (
            <Field label="Kategori">
              <NativeSelect testid="history-category-filter" value={cat} onChange={setCat} placeholder="Semua kategori" options={(cats.data ?? []).map((c) => ({ value: c.id, label: c.name }))} />
            </Field>
          )}
        </div>
        {(start || end || q || cat) && (
          <Button className={`${btnSecondary} mt-4`} onClick={resetFilters} data-testid="history-reset-filter-button">Hapus Filter</Button>
        )}
      </Panel>

      <p className="mb-3 text-base text-[#40594B]" data-testid="history-count">
        {list.isLoading ? "Memuat..." : `${records.length} catatan ditemukan.`}
      </p>
      <div className="flex flex-col gap-3" data-testid="history-list">
        {!list.isLoading && records.length === 0 && <EmptyState text="Belum ada catatan." />}
        {records.map((rec) =>
          rec.kind === "masuk" ? <IncomingRow key={rec.r.id} r={rec.r} actions={actions(rec)} />
            : rec.kind === "keluar" ? <OutgoingRow key={rec.r.id} r={rec.r} actions={actions(rec)} />
              : <DonationRow key={rec.r.id} r={rec.r} actions={actions(rec)} />,
        )}
      </div>

      {detail && <DetailDialog rec={detail} onClose={() => setDetail(null)} />}
      {editing && <EditDialog rec={editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Hapus catatan ini?"
        description={deleting?.kind === "sumbangan"
          ? "Catatan sumbangan ini akan dihapus dan tidak bisa dikembalikan."
          : "Catatan ini akan dihapus dan jumlah stok barang akan disesuaikan secara otomatis."}
        onConfirm={() => deleting && remove.mutate(deleting)}
        pending={remove.isPending}
      />
    </Restricted>
  );
}
