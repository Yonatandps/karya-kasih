import { useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { btnSecondary, inputCls, StatusBadge } from "@/components/common";
import { formatQty } from "@/lib/format";
import type { Item } from "@/lib/types";

/** Search-and-pick an existing item; optionally offer "add new item" for an unknown name. */
export default function ItemPicker({
  items, selected, newName, onSelect, onNew, onClear, loading,
}: {
  items: Item[];
  selected: Item | null;
  newName?: string | null;
  onSelect: (item: Item) => void;
  onNew?: (name: string) => void;
  onClear: () => void;
  loading?: boolean;
}) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const matches = useMemo(
    () => items.filter((i) => i.name.toLowerCase().includes(q)).slice(0, 8),
    [items, q],
  );
  const exact = items.some((i) => i.name.toLowerCase() === q);

  if (selected) {
    return (
      <div className="flex flex-col gap-3 rounded-xl border-2 border-[#2E7D5B] bg-[#E8F5E9] p-4 sm:flex-row sm:items-center sm:justify-between" data-testid="item-picker-selected">
        <div>
          <p className="text-lg font-bold text-[#14261C]" data-testid="item-picker-selected-name">{selected.name}</p>
          <p className="text-base text-[#1B5E3C]">
            {selected.category_name} · Stok: {formatQty(selected.stock)} {selected.unit_name}
          </p>
        </div>
        <Button className={btnSecondary} onClick={() => { onClear(); setQuery(""); }} data-testid="item-picker-change-button">
          Ganti Barang
        </Button>
      </div>
    );
  }

  if (newName) {
    return (
      <div className="flex flex-col gap-3 rounded-xl border-2 border-dashed border-[#2E7D5B] bg-white p-4 sm:flex-row sm:items-center sm:justify-between" data-testid="item-picker-new">
        <div>
          <p className="text-sm font-semibold text-[#2E7D5B]">Barang baru</p>
          <p className="text-lg font-bold text-[#14261C]">{newName}</p>
        </div>
        <Button className={btnSecondary} onClick={() => { onClear(); setQuery(""); }} data-testid="item-picker-change-button">
          Ganti Barang
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-[#5C7366]" />
        <Input
          className={`${inputCls} pl-12`}
          placeholder="Ketik nama barang, misalnya: Beras"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          data-testid="item-picker-search-input"
        />
      </div>
      {loading && <p className="text-base text-[#40594B]">Memuat daftar barang...</p>}
      <div className="flex flex-col gap-2" data-testid="item-picker-list">
        {matches.map((i) => (
          <button
            key={i.id}
            type="button"
            onClick={() => { onSelect(i); setQuery(""); }}
            data-testid={`item-picker-option-${i.id}`}
            className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-[#D8E2DC] bg-white px-4 py-3 text-left transition-colors duration-150 hover:border-[#2E7D5B] hover:bg-[#EAF2EC]"
          >
            <span>
              <span className="block text-base font-semibold text-[#14261C]">{i.name}</span>
              <span className="block text-sm text-[#4A6154]">
                {i.category_name} · Stok {formatQty(i.stock)} {i.unit_name}
              </span>
            </span>
            {i.status !== "cukup" && <StatusBadge status={i.status} />}
          </button>
        ))}
        {!loading && matches.length === 0 && !onNew && (
          <p className="rounded-xl bg-[#F4F7F5] p-4 text-base text-[#40594B]">Barang tidak ditemukan.</p>
        )}
        {onNew && q && !exact && (
          <button
            type="button"
            onClick={() => { onNew(query.trim()); setQuery(""); }}
            data-testid="item-picker-add-new-button"
            className="flex min-h-14 items-center gap-3 rounded-xl border-2 border-dashed border-[#2E7D5B] bg-white px-4 py-3 text-left text-base font-semibold text-[#1B5E3C] transition-colors duration-150 hover:bg-[#EAF2EC]"
          >
            <Plus className="size-5" /> Tambah barang baru: "{query.trim()}"
          </button>
        )}
      </div>
    </div>
  );
}
