import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, Field, Restricted, PageHeader, Panel, btnPrimary, inputCls } from "@/components/common";
import ItemPicker from "@/components/ItemPicker";
import { OutgoingRow } from "@/components/RecordRows";
import { apiGet, apiPost } from "@/lib/api";
import { errorMessage, formatQty, parseQty } from "@/lib/format";
import { can, refreshRecords, useItems, useOptions, useToday, useUser } from "@/lib/queries";
import { cn } from "@/lib/utils";
import type { Item, OptionItem, Outgoing, OutgoingCreate } from "@/lib/types";

export const isOther = (name: string) => name.trim().toLowerCase() === "lainnya";

export function ReasonChips({ reasons, value, onChange }: { reasons: OptionItem[]; value: string; onChange: (id: string) => void }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2" data-testid="reason-chips">
      {reasons.map((r) => {
        const active = r.id === value;
        return (
          <button
            key={r.id}
            type="button"
            onClick={() => onChange(r.id)}
            aria-pressed={active}
            data-testid={`reason-chip-${r.id}`}
            className={cn(
              "flex min-h-14 items-center gap-3 rounded-xl border-2 px-4 py-3 text-left text-base font-semibold transition-colors duration-150",
              active ? "border-[#2E7D5B] bg-[#E8F5E9] text-[#1B5E3C]" : "border-[#D8E2DC] bg-white text-[#14261C] hover:border-[#2E7D5B]",
            )}
          >
            <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full border-2", active ? "border-[#2E7D5B] bg-[#2E7D5B] text-white" : "border-[#9FB3A7]")}>
              {active && <Check className="size-4" />}
            </span>
            {r.name}
          </button>
        );
      })}
    </div>
  );
}

export default function BarangKeluar() {
  const user = useUser();
  const qc = useQueryClient();
  const today = useToday();
  const items = useItems(can(user, "barang", 2));
  const reasons = useOptions("reasons");
  const recent = useQuery({ queryKey: ["outgoing", "recent"], queryFn: () => apiGet<Outgoing[]>("/outgoing?limit=5"), enabled: can(user, "barang", 2) });

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [qty, setQty] = useState("");
  const [date, setDate] = useState("");
  const [reasonId, setReasonId] = useState("");
  const [otherNote, setOtherNote] = useState("");
  const [error, setError] = useState("");

  // Always read the live stock from the items query so it reflects other saves.
  const selected: Item | null = items.data?.find((i) => i.id === selectedId) ?? null;
  const reason = reasons.data?.find((r) => r.id === reasonId);
  const quantity = parseQty(qty);
  const overStock = selected !== null && quantity > selected.stock;

  const save = useMutation({
    mutationFn: (body: OutgoingCreate) => apiPost<Outgoing>("/outgoing", body),
    onSuccess: async (rec) => {
      refreshRecords(qc);
      await qc.refetchQueries({ queryKey: ["items"] });
      const fresh = qc.getQueryData<Item[]>(["items"])?.find((i) => i.id === rec.item_id);
      toast.success("Barang keluar berhasil disimpan.", {
        description: fresh ? `Sisa stok ${fresh.name}: ${formatQty(fresh.stock)} ${fresh.unit_name}.` : undefined,
      });
      setSelectedId(null); setQty(""); setReasonId(""); setOtherNote(""); setError("");
    },
    onError: (e) => setError(errorMessage(e)),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!selected) return setError("Mohon pilih barang terlebih dahulu.");
    if (!(quantity > 0)) return setError("Mohon isi jumlah barang dengan angka lebih dari 0.");
    if (overStock) return setError(`Stok tidak mencukupi. Stok tersedia hanya ${formatQty(selected.stock)} ${selected.unit_name}.`);
    if (!reason) return setError("Mohon pilih keterangan barang keluar.");
    if (isOther(reason.name) && !otherNote.trim()) return setError("Mohon isi penjelasan untuk keterangan \"Lainnya\".");
    save.mutate({ item_id: selected.id, quantity, date: date || today, reason_id: reason.id, other_note: isOther(reason.name) ? otherNote : "" });
  };

  return (
    <Restricted allowed={can(user, "barang", 2)}>
      <PageHeader title="Barang Keluar" subtitle="Catat barang yang dikeluarkan atau digunakan oleh panti." />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel>
          <form onSubmit={submit} className="flex flex-col gap-6" data-testid="outgoing-form">
            <Field label="1. Pilih Barang">
              <ItemPicker
                items={(items.data ?? []).filter((i) => i.stock > 0 || i.id === selectedId)}
                loading={items.isLoading}
                selected={selected}
                onSelect={(i) => setSelectedId(i.id)}
                onClear={() => setSelectedId(null)}
              />
            </Field>

            {selected && (
              <div className="grid grid-cols-3 gap-3 rounded-xl bg-[#F4F7F5] p-4" data-testid="outgoing-item-info">
                <div>
                  <p className="text-sm text-[#4A6154]">Kategori</p>
                  <p className="text-base font-semibold" data-testid="outgoing-item-category">{selected.category_name}</p>
                </div>
                <div>
                  <p className="text-sm text-[#4A6154]">Stok Tersedia</p>
                  <p className="text-lg font-extrabold text-[#1B5E3C]" data-testid="outgoing-item-stock">{formatQty(selected.stock)}</p>
                </div>
                <div>
                  <p className="text-sm text-[#4A6154]">Satuan</p>
                  <p className="text-base font-semibold" data-testid="outgoing-item-unit">{selected.unit_name}</p>
                </div>
              </div>
            )}

            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="2. Jumlah yang Dikeluarkan" htmlFor="qty">
                <div className="flex items-center gap-3">
                  <Input id="qty" inputMode="decimal" className={cn(inputCls, overStock && "border-[#B91C1C]")} value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Contoh: 2" data-testid="outgoing-quantity-input" />
                  {selected && <span className="text-lg font-semibold text-[#1B5E3C]">{selected.unit_name}</span>}
                </div>
                {overStock && selected && (
                  <p className="text-base font-semibold text-[#B91C1C]" data-testid="outgoing-stock-warning">
                    Stok tidak mencukupi. Stok tersedia hanya {formatQty(selected.stock)} {selected.unit_name}.
                  </p>
                )}
              </Field>
              <Field label="3. Tanggal Barang Keluar" htmlFor="date">
                <Input id="date" type="date" className={inputCls} value={date || today} max={today} onChange={(e) => setDate(e.target.value)} data-testid="outgoing-date-input" />
              </Field>
            </div>

            <Field label="4. Keterangan Barang Keluar">
              <ReasonChips reasons={reasons.data ?? []} value={reasonId} onChange={setReasonId} />
            </Field>
            {reason && isOther(reason.name) && (
              <Field label="Penjelasan Lainnya" htmlFor="other">
                <Textarea id="other" className="min-h-20 rounded-xl bg-white px-4 py-3 text-base md:text-base" value={otherNote} onChange={(e) => setOtherNote(e.target.value)} placeholder="Tuliskan penjelasan singkat" data-testid="outgoing-other-note-input" />
              </Field>
            )}

            {error && <p className="rounded-xl bg-[#FEE2E2] px-4 py-3 text-base font-medium text-[#991B1B]" role="alert" data-testid="outgoing-error">{error}</p>}

            <Button type="submit" className={`${btnPrimary} h-14 text-lg`} disabled={save.isPending || overStock} data-testid="outgoing-submit-button">
              {save.isPending ? "Menyimpan..." : "Simpan Barang Keluar"}
            </Button>
          </form>
        </Panel>

        <Panel>
          <h2 className="mb-4 text-xl font-bold">Baru Saja Dicatat</h2>
          <div className="flex flex-col gap-3" data-testid="outgoing-recent-list">
            {recent.data && !recent.isError && recent.data.length > 0
              ? recent.data.map((r) => <OutgoingRow key={r.id} r={r} />)
              : <EmptyState text="Belum ada barang keluar." />}
          </div>
        </Panel>
      </div>
    </Restricted>
  );
}
