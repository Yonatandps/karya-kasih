import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, Field, Restricted, NativeSelect, PageHeader, Panel, btnPrimary, inputCls } from "@/components/common";
import ItemPicker from "@/components/ItemPicker";
import { IncomingRow } from "@/components/RecordRows";
import { apiGet, apiPost } from "@/lib/api";
import { errorMessage, formatQty, parseQty } from "@/lib/format";
import { can, refreshRecords, useItems, useOptions, useToday, useUser } from "@/lib/queries";
import type { Incoming, IncomingCreate, Item } from "@/lib/types";

export default function BarangMasuk() {
  const user = useUser();
  const qc = useQueryClient();
  const today = useToday();
  const items = useItems(can(user, "barang", 2));
  const cats = useOptions("categories");
  const units = useOptions("units");
  const recent = useQuery({ queryKey: ["incoming", "recent"], queryFn: () => apiGet<Incoming[]>("/incoming?limit=5"), enabled: can(user, "barang", 2) });

  const [selected, setSelected] = useState<Item | null>(null);
  const [newName, setNewName] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState("");
  const [unitId, setUnitId] = useState("");
  const [qty, setQty] = useState("");
  const [date, setDate] = useState("");
  const [giver, setGiver] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const reset = () => {
    setSelected(null); setNewName(null); setCategoryId(""); setUnitId("");
    setQty(""); setGiver(""); setNote(""); setError("");
  };

  const save = useMutation({
    mutationFn: (body: IncomingCreate) => apiPost<Incoming>("/incoming", body),
    onSuccess: async (rec) => {
      refreshRecords(qc);
      await qc.refetchQueries({ queryKey: ["items"] });
      const fresh = qc.getQueryData<Item[]>(["items"])?.find((i) => i.id === rec.item_id);
      toast.success("Barang masuk berhasil disimpan.", {
        description: fresh ? `Stok ${fresh.name} sekarang ${formatQty(fresh.stock)} ${fresh.unit_name}.` : undefined,
      });
      reset();
    },
    onError: (e) => setError(errorMessage(e)),
  });

  const unitName = selected?.unit_name ?? units.data?.find((u) => u.id === unitId)?.name ?? "";

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError("");
    const quantity = parseQty(qty);
    if (!selected && !newName) return setError("Mohon pilih atau tulis nama barang terlebih dahulu.");
    if (newName && !categoryId) return setError("Mohon pilih kategori barang.");
    if (newName && !unitId) return setError("Mohon pilih satuan barang.");
    if (!(quantity > 0)) return setError("Mohon isi jumlah barang dengan angka lebih dari 0.");
    save.mutate({
      item_id: selected?.id ?? null,
      new_item: newName ? { name: newName, category_id: categoryId, unit_id: unitId } : null,
      quantity,
      date: date || today,
      giver,
      note,
    });
  };

  return (
    <Restricted allowed={can(user, "barang", 2)}>
      <PageHeader title="Barang Masuk" subtitle="Catat barang yang diterima oleh panti." />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel>
          <form onSubmit={submit} className="flex flex-col gap-6" data-testid="incoming-form">
            <Field label="1. Nama Barang">
              <ItemPicker
                items={items.data ?? []}
                loading={items.isLoading}
                selected={selected}
                newName={newName}
                onSelect={(i) => { setSelected(i); setNewName(null); }}
                onNew={(n) => { setNewName(n); setSelected(null); }}
                onClear={() => { setSelected(null); setNewName(null); }}
              />
            </Field>

            {newName && (
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Kategori Barang" htmlFor="category">
                  <NativeSelect
                    id="category"
                    testid="incoming-category-select"
                    value={categoryId}
                    onChange={setCategoryId}
                    placeholder="-- Pilih kategori --"
                    options={(cats.data ?? []).map((c) => ({ value: c.id, label: c.name }))}
                  />
                </Field>
                <Field label="Satuan Barang" htmlFor="unit">
                  <NativeSelect
                    id="unit"
                    testid="incoming-unit-select"
                    value={unitId}
                    onChange={setUnitId}
                    placeholder="-- Pilih satuan --"
                    options={(units.data ?? []).map((u) => ({ value: u.id, label: u.name }))}
                  />
                </Field>
              </div>
            )}

            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="2. Jumlah Barang" htmlFor="qty">
                <div className="flex items-center gap-3">
                  <Input id="qty" inputMode="decimal" className={inputCls} value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Contoh: 10" data-testid="incoming-quantity-input" />
                  {unitName && <span className="text-lg font-semibold text-[#1B5E3C]" data-testid="incoming-unit-label">{unitName}</span>}
                </div>
              </Field>
              <Field label="3. Tanggal Diterima" htmlFor="date">
                <Input id="date" type="date" className={inputCls} value={date || today} max={today} onChange={(e) => setDate(e.target.value)} data-testid="incoming-date-input" />
              </Field>
            </div>

            <Field label="Nama Pemberi / Sumber Barang" hint="(boleh dikosongkan)" htmlFor="giver">
              <Input id="giver" className={inputCls} value={giver} onChange={(e) => setGiver(e.target.value)} placeholder="Contoh: Bapak Andi" data-testid="incoming-giver-input" />
            </Field>
            <Field label="Catatan Tambahan" hint="(boleh dikosongkan)" htmlFor="note">
              <Textarea id="note" className="min-h-20 rounded-xl bg-white px-4 py-3 text-base md:text-base" value={note} onChange={(e) => setNote(e.target.value)} data-testid="incoming-note-input" />
            </Field>

            {error && <p className="rounded-xl bg-[#FEE2E2] px-4 py-3 text-base font-medium text-[#991B1B]" role="alert" data-testid="incoming-error">{error}</p>}

            <Button type="submit" className={`${btnPrimary} h-14 text-lg`} disabled={save.isPending} data-testid="incoming-submit-button">
              {save.isPending ? "Menyimpan..." : "Simpan Barang Masuk"}
            </Button>
          </form>
        </Panel>

        <Panel>
          <h2 className="mb-4 text-xl font-bold">Baru Saja Dicatat</h2>
          <div className="flex flex-col gap-3" data-testid="incoming-recent-list">
            {recent.data && !recent.isError && recent.data.length > 0
              ? recent.data.map((r) => <IncomingRow key={r.id} r={r} />)
              : <EmptyState text="Belum ada barang masuk." />}
          </div>
        </Panel>
      </div>
    </Restricted>
  );
}
