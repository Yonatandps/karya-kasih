import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, Field, Restricted, PageHeader, Panel, btnPrimary, btnSecondary, inputCls } from "@/components/common";
import { DonationRow } from "@/components/RecordRows";
import { apiGet, apiPost } from "@/lib/api";
import { buildQuery, digitsOnly, errorMessage, formatRupiah, formatThousands } from "@/lib/format";
import { can, refreshRecords, useToday, useUser } from "@/lib/queries";
import type { Donation, DonationCreate, DonationSummary } from "@/lib/types";

export function RupiahInput({ value, onChange, testid }: { value: string; onChange: (digits: string) => void; testid: string }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-base font-bold text-[#40594B]">Rp</span>
      <Input
        inputMode="numeric"
        className={`${inputCls} pl-12 text-lg font-semibold md:text-lg`}
        value={formatThousands(value)}
        onChange={(e) => onChange(digitsOnly(e.target.value))}
        placeholder="1.000.000"
        data-testid={testid}
      />
    </div>
  );
}

export default function Sumbangan() {
  const user = useUser();
  const canAdd = can(user, "sumbangan", 2);
  const qc = useQueryClient();
  const today = useToday();
  const [donor, setDonor] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [searchDate, setSearchDate] = useState("");

  const summary = useQuery({ queryKey: ["donation-summary"], queryFn: () => apiGet<DonationSummary>("/donations/summary"), enabled: can(user, "sumbangan") });
  const list = useQuery({
    queryKey: ["donations", search, searchDate],
    queryFn: () => apiGet<Donation[]>(`/donations${buildQuery({ q: search.trim(), start: searchDate, end: searchDate })}`),
    enabled: can(user, "sumbangan"),
  });

  const save = useMutation({
    mutationFn: (body: DonationCreate) => apiPost<Donation>("/donations", body),
    onSuccess: (d) => {
      refreshRecords(qc);
      toast.success("Sumbangan berhasil disimpan.", { description: `${d.donor_name} — ${formatRupiah(d.amount)}` });
      setDonor(""); setAmount(""); setNote(""); setError("");
    },
    onError: (e) => setError(errorMessage(e)),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!donor.trim()) return setError("Mohon isi nama penyumbang.");
    if (!amount || Number(amount) <= 0) return setError("Mohon isi jumlah sumbangan.");
    save.mutate({ donor_name: donor.trim(), amount: Number(amount), date: date || today, note });
  };

  const s = summary.isError ? undefined : summary.data;
  const cards = [
    { label: "Sumbangan Hari Ini", value: s?.today, testid: "donation-summary-today" },
    { label: "Sumbangan Bulan Ini", value: s?.month, testid: "donation-summary-month" },
    { label: "Total Seluruh Sumbangan", value: s?.total, testid: "donation-summary-total" },
  ];

  return (
    <Restricted allowed={can(user, "sumbangan")}>
      <PageHeader title="Sumbangan Uang" subtitle="Catat sumbangan uang yang diterima Karya Kasih Jakarta." />
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl border border-[#D8E2DC] bg-white p-5" data-testid={c.testid}>
            <p className="text-base text-[#40594B]">{c.label}</p>
            <p className="mt-1 text-[24px] font-extrabold text-[#075985]" data-testid={`${c.testid}-value`}>
              {c.value !== undefined ? formatRupiah(c.value) : "–"}
            </p>
          </div>
        ))}
      </div>

      <div className={canAdd ? "grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" : "grid gap-6"}>
        {canAdd && <Panel>
          <h2 className="mb-4 text-xl font-bold">Catat Sumbangan Baru</h2>
          <form onSubmit={submit} className="flex flex-col gap-5" data-testid="donation-form">
            <Field label="1. Nama Penyumbang" htmlFor="donor">
              <Input id="donor" className={inputCls} value={donor} onChange={(e) => setDonor(e.target.value)} placeholder="Contoh: Bapak Andi" data-testid="donation-donor-input" />
            </Field>
            <Field label="2. Jumlah Sumbangan">
              <RupiahInput value={amount} onChange={setAmount} testid="donation-amount-input" />
            </Field>
            <Field label="3. Tanggal Menerima" htmlFor="ddate">
              <Input id="ddate" type="date" className={inputCls} value={date || today} max={today} onChange={(e) => setDate(e.target.value)} data-testid="donation-date-input" />
            </Field>
            <Field label="Catatan Tambahan" hint="(boleh dikosongkan)" htmlFor="dnote">
              <Textarea id="dnote" className="min-h-20 rounded-xl bg-white px-4 py-3 text-base md:text-base" value={note} onChange={(e) => setNote(e.target.value)} data-testid="donation-note-input" />
            </Field>
            {error && <p className="rounded-xl bg-[#FEE2E2] px-4 py-3 text-base font-medium text-[#991B1B]" role="alert" data-testid="donation-error">{error}</p>}
            <Button type="submit" className={`${btnPrimary} h-14 text-lg`} disabled={save.isPending} data-testid="donation-submit-button">
              {save.isPending ? "Menyimpan..." : "Simpan Sumbangan"}
            </Button>
          </form>
        </Panel>}

        <Panel>
          <h2 className="mb-4 text-xl font-bold">Daftar Sumbangan</h2>
          <div className="mb-4 grid gap-3 sm:grid-cols-[2fr_1fr_auto]">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-[#5C7366]" />
              <Input className={`${inputCls} pl-12`} placeholder="Cari nama penyumbang..." value={search} onChange={(e) => setSearch(e.target.value)} data-testid="donation-search-input" />
            </div>
            <Input type="date" className={inputCls} value={searchDate} onChange={(e) => setSearchDate(e.target.value)} aria-label="Cari berdasarkan tanggal" data-testid="donation-search-date-input" />
            {(search || searchDate) && (
              <Button className={btnSecondary} onClick={() => { setSearch(""); setSearchDate(""); }} data-testid="donation-search-reset-button">Hapus Filter</Button>
            )}
          </div>
          <div className="flex flex-col gap-3" data-testid="donation-list">
            {list.data && !list.isError && list.data.length > 0
              ? list.data.map((d) => <DonationRow key={d.id} r={d} />)
              : <EmptyState text={list.isLoading ? "Memuat..." : "Belum ada sumbangan yang cocok."} />}
          </div>
        </Panel>
      </div>
    </Restricted>
  );
}
