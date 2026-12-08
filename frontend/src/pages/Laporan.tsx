import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileDown, FileSpreadsheet, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, Field, NativeSelect, PageHeader, Panel, Restricted, btnPrimary, btnSecondary, inputCls } from "@/components/common";
import { useFields } from "@/components/DynamicFields";
import { apiGet } from "@/lib/api";
import { buildQuery, firstOfMonth } from "@/lib/format";
import { can, useToday, useUser } from "@/lib/queries";
import { cn } from "@/lib/utils";
import type { Module, Report, ReportKind, Room, User } from "@/lib/types";

const KINDS: { key: ReportKind; label: string; module: Module }[] = [
  { key: "masuk", label: "Laporan Barang Masuk", module: "barang" },
  { key: "keluar", label: "Laporan Barang Keluar", module: "barang" },
  { key: "stok", label: "Laporan Stok Barang", module: "barang" },
  { key: "sumbangan", label: "Laporan Sumbangan", module: "sumbangan" },
  { key: "oma", label: "Laporan Data Oma", module: "oma" },
  { key: "inventaris", label: "Laporan Inventaris per Ruangan", module: "inventaris" },
];
const DATED: ReportKind[] = ["masuk", "keluar", "sumbangan"];
export const reportKindsFor = (u: User) => KINDS.filter((k) => can(u, k.module));

function OmaStatusFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const fields = useFields("oma");
  const status = fields.data?.find((f) => f.label.trim().toLowerCase() === "status" && f.type === "pilihan");
  if (!status) return <p className="text-base text-[#40594B]">Laporan berisi seluruh data oma dengan semua isian formulirnya.</p>;
  return (
    <Field label="Status Oma">
      <NativeSelect testid="report-oma-status-filter" value={value} onChange={onChange} placeholder="Semua status" options={status.options.map((o) => ({ value: o, label: o }))} />
    </Field>
  );
}

function RoomFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const rooms = useQuery({ queryKey: ["rooms", "report"], queryFn: () => apiGet<Room[]>("/rooms?include_inactive=true") });
  return (
    <Field label="Ruangan">
      <NativeSelect testid="report-room-filter" value={value} onChange={onChange} placeholder="Semua ruangan" options={(rooms.data ?? []).map((r) => ({ value: r.id, label: r.name }))} />
    </Field>
  );
}

function LaporanContent() {
  const today = useToday();
  const user = useUser();
  const kinds = reportKindsFor(user);
  const [kind, setKind] = useState<ReportKind>(kinds[0]?.key ?? "masuk");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const s = start || firstOfMonth(today);
  const e = end || today;
  const [status, setStatus] = useState("");
  const [roomId, setRoomId] = useState("");
  const params: Record<string, string | undefined> =
    DATED.includes(kind) ? { start: s, end: e } : kind === "oma" ? { status } : kind === "inventaris" ? { room_id: roomId } : {};
  const qs = buildQuery(params);

  const rep = useQuery({ queryKey: ["report", kind, qs], queryFn: () => apiGet<Report>(`/reports/${kind}${qs}`) });
  const data = rep.isError ? undefined : rep.data;
  const dl = (format: "pdf" | "xlsx") => `/api/reports/${kind}/download${buildQuery({ format, ...params })}`;
  const linkCls = "inline-flex items-center justify-center gap-2";

  return (
    <div>
      <div className="print:hidden">
        <PageHeader title="Laporan" subtitle="Lihat, cetak, atau unduh laporan." />
        <div className="mb-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-3" data-testid="report-kind-tabs">
          {kinds.map((k) => (
            <button
              key={k.key}
              onClick={() => setKind(k.key)}
              data-testid={`report-kind-${k.key}`}
              className={cn(
                "min-h-14 rounded-xl border-2 px-4 text-base font-bold transition-colors duration-150",
                kind === k.key ? "border-[#2E7D5B] bg-[#2E7D5B] text-white" : "border-[#D8E2DC] bg-white text-[#14261C] hover:border-[#2E7D5B]",
              )}
            >
              {k.label}
            </button>
          ))}
        </div>
        <Panel className="mb-5 flex flex-col gap-4">
          {kind === "oma" ? (
            <OmaStatusFilter value={status} onChange={setStatus} />
          ) : kind === "inventaris" ? (
            <RoomFilter value={roomId} onChange={setRoomId} />
          ) : DATED.includes(kind) ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Tanggal Mulai"><Input type="date" className={inputCls} value={s} onChange={(ev) => setStart(ev.target.value)} data-testid="report-start-date-input" /></Field>
              <Field label="Tanggal Akhir"><Input type="date" className={inputCls} value={e} onChange={(ev) => setEnd(ev.target.value)} data-testid="report-end-date-input" /></Field>
            </div>
          ) : (
            <p className="text-base text-[#40594B]">Laporan stok menampilkan seluruh stok barang saat ini.</p>
          )}
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button className={btnPrimary} onClick={() => window.print()} data-testid="report-print-button">
              <Printer className="size-5" /> Cetak Laporan
            </Button>
            <a href={dl("pdf")} download className={cn(btnSecondary, linkCls)} data-testid="report-download-pdf-button">
              <FileDown className="size-5" /> Unduh PDF
            </a>
            <a href={dl("xlsx")} download className={cn(btnSecondary, linkCls)} data-testid="report-download-excel-button">
              <FileSpreadsheet className="size-5" /> Unduh Excel
            </a>
          </div>
        </Panel>
      </div>

      <Panel className="print:border-0 print:p-0" data-testid="report-preview">
        <div className="mb-4">
          <p className="text-sm font-semibold tracking-wide text-[#2E7D5B]">LOGISTIK KARYA KASIH JAKARTA</p>
          <h2 className="text-2xl font-bold" data-testid="report-title">{data?.title ?? KINDS.find((k) => k.key === kind)?.label}</h2>
          {data && <p className="text-base text-[#40594B]" data-testid="report-period">{data.period}</p>}
        </div>
        {rep.isLoading && <div className="h-24 animate-pulse rounded-xl bg-[#F4F7F5]" />}
        {data && data.rows.length === 0 && <EmptyState text="Tidak ada data pada periode ini." testid="report-empty" />}
        {data && data.rows.length > 0 && (
          <Table className="text-base" data-testid="report-table">
            <TableHeader>
              <TableRow className="bg-[#E8F5E9] hover:bg-[#E8F5E9]">
                {data.headers.map((h) => <TableHead key={h} className="h-12 text-base font-bold text-[#14261C]">{h}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.rows.map((r, i) => (
                <TableRow key={i}>
                  {r.map((c, j) => <TableCell key={j} className="py-3 text-base whitespace-normal">{c}</TableCell>)}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {data && <p className="mt-4 text-base font-semibold" data-testid="report-summary">{data.summary}</p>}
      </Panel>
    </div>
  );
}

export default function Laporan() {
  const user = useUser();
  return (
    <Restricted allowed={can(user, "laporan") && reportKindsFor(user).length > 0}>
      <LaporanContent />
    </Restricted>
  );
}
