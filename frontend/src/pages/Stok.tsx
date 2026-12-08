import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  ConfirmDialog, EmptyState, Field, NativeSelect, PageHeader, Panel, Restricted, StatusBadge, btnPrimary, btnSecondary, inputCls,
} from "@/components/common";
import { apiDelete, apiPut } from "@/lib/api";
import { errorMessage, formatDateTime, formatQty, parseQty } from "@/lib/format";
import { can, refreshRecords, useItems, useOptions, useUser } from "@/lib/queries";
import { cn } from "@/lib/utils";
import type { Item, ItemUpdate, StockStatus } from "@/lib/types";

type Filter = "semua" | StockStatus;

function EditItemDialog({ item, onClose }: { item: Item; onClose: () => void }) {
  const qc = useQueryClient();
  const cats = useOptions("categories", true);
  const units = useOptions("units", true);
  const [name, setName] = useState(item.name);
  const [categoryId, setCategoryId] = useState(item.category_id);
  const [unitId, setUnitId] = useState(item.unit_id);
  const [minStock, setMinStock] = useState(String(item.min_stock));
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);

  const save = useMutation({
    mutationFn: (body: ItemUpdate) => apiPut<Item>(`/items/${item.id}`, body),
    onSuccess: () => { refreshRecords(qc); toast.success("Data barang berhasil diperbarui."); onClose(); },
    onError: (e) => setError(errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: () => apiDelete(`/items/${item.id}`),
    onSuccess: () => { refreshRecords(qc); toast.success("Barang berhasil dihapus."); onClose(); },
    onError: (e) => { setConfirm(false); setError(errorMessage(e)); },
  });

  const submit = () => {
    const min = parseQty(minStock);
    if (!name.trim()) return setError("Nama barang tidak boleh kosong.");
    if (!(min >= 0)) return setError("Batas stok menipis harus berupa angka.");
    save.mutate({ name: name.trim(), category_id: categoryId, unit_id: unitId, min_stock: min });
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg" data-testid="edit-item-dialog">
        <DialogHeader><DialogTitle className="text-xl">Ubah Data Barang</DialogTitle></DialogHeader>
        <div className="flex flex-col gap-4">
          <Field label="Nama Barang"><Input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} data-testid="edit-item-name-input" /></Field>
          <Field label="Kategori">
            <NativeSelect testid="edit-item-category-select" value={categoryId} onChange={setCategoryId} options={(cats.data ?? []).map((c) => ({ value: c.id, label: c.name }))} />
          </Field>
          <Field label="Satuan">
            <NativeSelect testid="edit-item-unit-select" value={unitId} onChange={setUnitId} options={(units.data ?? []).map((u) => ({ value: u.id, label: u.name }))} />
          </Field>
          <Field label="Batas Stok Menipis" hint="(peringatan muncul jika stok sama atau di bawah angka ini)">
            <Input className={inputCls} inputMode="decimal" value={minStock} onChange={(e) => setMinStock(e.target.value)} data-testid="edit-item-min-stock-input" />
          </Field>
          <p className="text-sm text-[#4A6154]">Jumlah stok tidak diubah di sini. Stok berubah otomatis melalui Barang Masuk dan Barang Keluar.</p>
          {error && <p className="rounded-xl bg-[#FEE2E2] px-4 py-3 text-base text-[#991B1B]" data-testid="edit-item-error">{error}</p>}
        </div>
        <DialogFooter className="gap-3 sm:justify-between">
          <Button className="h-12 rounded-xl border border-[#F3B4B4] bg-white px-5 text-base font-semibold text-[#B91C1C] hover:bg-[#FEE2E2]" onClick={() => setConfirm(true)} data-testid="edit-item-delete-button">
            Hapus Barang
          </Button>
          <div className="flex gap-3">
            <Button className={btnSecondary} onClick={onClose} data-testid="edit-item-cancel-button">Batal</Button>
            <Button className={btnPrimary} onClick={submit} disabled={save.isPending} data-testid="edit-item-save-button">Simpan</Button>
          </div>
        </DialogFooter>
        <ConfirmDialog
          open={confirm}
          onOpenChange={setConfirm}
          title="Hapus barang ini?"
          description={`Barang "${item.name}" akan dihapus dari daftar stok. Barang yang sudah memiliki catatan tidak bisa dihapus.`}
          onConfirm={() => remove.mutate()}
          pending={remove.isPending}
        />
      </DialogContent>
    </Dialog>
  );
}

export default function Stok() {
  const user = useUser();
  const items = useItems(can(user, "barang"));
  const cats = useOptions("categories", true);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [filter, setFilter] = useState<Filter>("semua");
  const [editing, setEditing] = useState<Item | null>(null);

  const all = items.isError ? [] : items.data ?? [];
  const counts = { menipis: all.filter((i) => i.status === "menipis").length, habis: all.filter((i) => i.status === "habis").length };
  const list = useMemo(
    () => all.filter((i) =>
      i.name.toLowerCase().includes(q.trim().toLowerCase()) && (!cat || i.category_id === cat) && (filter === "semua" || i.status === filter)),
    [all, q, cat, filter],
  );

  const chips: { key: Filter; label: string }[] = [
    { key: "semua", label: `Semua (${all.length})` },
    { key: "menipis", label: `Stok Menipis (${counts.menipis})` },
    { key: "habis", label: `Habis (${counts.habis})` },
  ];

  return (
    <Restricted allowed={can(user, "barang")}>
      <PageHeader title="Stok Barang" subtitle="Daftar semua barang yang ada di Karya Kasih Jakarta." />
      <Panel className="mb-5 flex flex-col gap-4">
        <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-[#5C7366]" />
            <Input className={`${inputCls} pl-12`} placeholder="Cari nama barang..." value={q} onChange={(e) => setQ(e.target.value)} data-testid="stock-search-input" />
          </div>
          <NativeSelect testid="stock-category-filter" value={cat} onChange={setCat} placeholder="Semua kategori" options={(cats.data ?? []).map((c) => ({ value: c.id, label: c.name }))} />
        </div>
        <div className="flex flex-wrap gap-2">
          {chips.map((c) => (
            <button
              key={c.key}
              onClick={() => setFilter(c.key)}
              data-testid={`stock-filter-${c.key}`}
              className={cn(
                "min-h-11 rounded-full border-2 px-4 text-base font-semibold transition-colors duration-150",
                filter === c.key ? "border-[#2E7D5B] bg-[#E8F5E9] text-[#1B5E3C]" : "border-[#D8E2DC] bg-white text-[#40594B] hover:border-[#2E7D5B]",
              )}
            >
              {c.label}
            </button>
          ))}
        </div>
      </Panel>

      <div className="flex flex-col gap-3" data-testid="stock-list">
        {items.isLoading && <div className="h-24 animate-pulse rounded-2xl bg-white" />}
        {!items.isLoading && list.length === 0 && <EmptyState text="Tidak ada barang yang cocok." testid="stock-empty" />}
        {list.map((i) => (
          <div key={i.id} data-testid={`stock-item-${i.id}`} className="grid gap-3 rounded-2xl border border-[#D8E2DC] bg-white p-4 sm:grid-cols-[2fr_1fr_auto] sm:items-center sm:p-5">
            <div>
              <p className="text-lg font-bold" data-testid={`stock-item-name-${i.id}`}>{i.name}</p>
              <p className="text-base text-[#40594B]">{i.category_name}</p>
              <p className="text-sm text-[#4A6154]">Terakhir diperbarui: {formatDateTime(i.updated_at)}</p>
            </div>
            <div className="flex items-center gap-3 sm:flex-col sm:items-start sm:gap-1">
              <p className="text-2xl font-extrabold text-[#14261C]" data-testid={`stock-item-qty-${i.id}`}>
                {formatQty(i.stock)} <span className="text-lg font-semibold text-[#40594B]">{i.unit_name}</span>
              </p>
              <StatusBadge status={i.status} testid={`stock-item-status-${i.id}`} />
            </div>
            {can(user, "barang", 3) && (
              <Button className={btnSecondary} onClick={() => setEditing(i)} data-testid={`stock-item-edit-${i.id}`}>Ubah</Button>
            )}
          </div>
        ))}
      </div>
      {editing && <EditItemDialog item={editing} onClose={() => setEditing(null)} />}
    </Restricted>
  );
}
