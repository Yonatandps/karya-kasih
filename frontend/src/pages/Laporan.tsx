import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileDown, FileSpreadsheet, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, Field, PageHeader, Panel, Restricted, btnPrimary, btnSecondary, inputCls } from "@/components/common";
import { apiGet } from "@/lib/api";
import { buildQuery, firstOfMonth } from "@/lib/format";
import { can, useToday, useUser } from "@/lib/queries";
import { cn } from "@/lib/utils";
import type { Report, ReportKind } from "@/lib/types";

const KINDS: { key: ReportKind; label: string }[] = [
  { key: "masuk", label: "Laporan Barang Masuk" },
  { key: "keluar", label: "Laporan Barang Keluar" },
  { key: "stok", label: "Laporan Stok Barang" },
  { key: "sumbangan", label: "Laporan Sumbangan" },
];

function LaporanContent() {
  const today = useToday();
  const user = useUser();
  const kinds = KINDS.filter((k) => can(user, k.key === "sumbangan" ? "sumbangan" : "barang"));
  const [kind, setKind] = useState<ReportKind>(kinds[0]?.key ?? "masuk");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const s = start || firstOfMonth(today);
  const e = end || today;
  const qs = kind === "stok" ? "" : buildQuery({ start: s, end: e });

  const rep = useQuery({ queryKey: ["report", kind, qs], queryFn: () => apiGet<Report>(`/reports/${kind}${qs}`) });
  const data = rep.isError ? undefined : rep.data;
  const dl = (format: "pdf" | "xlsx") => `/api/reports/${kind}/download${buildQuery({ format, ...(kind === "stok" ? {} : { start: s, end: e }) })}`;
  const linkCls = "inline-flex items-center justify-center gap-2";

  return (
    <div>
      <div className="print:hidden">
        <PageHeader title="Laporan" subtitle="Lihat, cetak, atau unduh laporan barang dan sumbangan." />
        <div className="mb-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-4" data-testid="report-kind-tabs">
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
          {kind !== "stok" ? (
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
    <Restricted allowed={can(user, "laporan") && (can(user, "barang") || can(user, "sumbangan"))}>
      <LaporanContent />
    </Restricted>
  );
}
