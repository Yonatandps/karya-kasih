import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { DoorOpen, Pencil, Plus, Search, SlidersHorizontal, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  ConfirmDialog, EmptyState, Field, NativeSelect, PageHeader, Panel, Restricted, btnPrimary, btnSecondary, inputCls,
} from "@/components/common";
import { DynamicForm, FieldManager, displayValue, missingRequired, titleOf, useFields } from "@/components/DynamicFields";
import { OptionManager } from "@/pages/Pengaturan";
import { apiDelete, apiGet, apiPost, apiPut } from "@/lib/api";
import { buildQuery, errorMessage, formatDateTime } from "@/lib/format";
import { can, useOptions, useUser } from "@/lib/queries";
import { cn } from "@/lib/utils";
import type { FieldDef, InventoryIn, InventoryItem, Room, RoomIn } from "@/lib/types";

type Tab = "barang" | "ruangan" | "kategori";
const delBtn = "h-11 rounded-xl border border-[#F3B4B4] bg-white px-4 text-base font-semibold text-[#B91C1C] hover:bg-[#FEE2E2]";
const errBox = "rounded-xl bg-[#FEE2E2] px-4 py-3 text-base text-[#991B1B]";

function refreshInv(qc: ReturnType<typeof useQueryClient>) {
  ["inventory", "rooms", "dashboard"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
}

function ItemDialog({ defs, rooms, item, defaultRoom, onClose }: {
  defs: FieldDef[]; rooms: Room[]; item: InventoryItem | null; defaultRoom: string; onClose: () => void;
}) {
  const qc = useQueryClient();
  const cats = useOptions("inv_categories");
  const [roomId, setRoomId] = useState(item?.room_id ?? defaultRoom);
  const [categoryId, setCategoryId] = useState(item?.category_id ?? "");
  const [qty, setQty] = useState(item ? String(item.quantity) : "1");
  const [values, setValues] = useState<Record<string, string>>(item?.values ?? {});
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: (b: InventoryIn) => (item ? apiPut<InventoryItem>(`/inventory/${item.id}`, b) : apiPost<InventoryItem>("/inventory", b)),
    onSuccess: () => { refreshInv(qc); toast.success(item ? "Barang inventaris berhasil diperbarui." : "Barang inventaris berhasil disimpan."); onClose(); },
    onError: (e) => setError(errorMessage(e)),
  });
  const submit = () => {
    setError("");
    if (!roomId) return setError("Mohon pilih ruangan.");
    if (!categoryId) return setError("Mohon pilih kategori.");
    const n = Number(qty);
    if (!Number.isInteger(n) || n < 0) return setError("Jumlah harus berupa angka bulat.");
    const miss = missingRequired(defs, values);
    if (miss) return setError(miss);
    save.mutate({ room_id: roomId, category_id: categoryId, quantity: n, values });
  };
  const catOpts = (cats.data ?? []).map((c) => ({ value: c.id, label: c.name }));
  if (item && !catOpts.some((c) => c.value === item.category_id)) catOpts.push({ value: item.category_id, label: item.category_name });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-lg" data-testid="inventory-dialog">
        <DialogHeader><DialogTitle className="text-xl">{item ? "Ubah Barang Inventaris" : "Tambah Barang Inventaris"}</DialogTitle></DialogHeader>
        <div className="flex flex-col gap-4">
          <Field label="Ruangan / Lokasi">
            <NativeSelect testid="inventory-room-select" value={roomId} onChange={setRoomId} placeholder="-- Pilih ruangan --" options={rooms.map((r) => ({ value: r.id, label: r.name }))} />
          </Field>
          <Field label="Kategori">
            <NativeSelect testid="inventory-category-select" value={categoryId} onChange={setCategoryId} placeholder="-- Pilih kategori --" options={catOpts} />
          </Field>
          <Field label="Jumlah">
            <Input className={inputCls} inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ""))} data-testid="inventory-quantity-input" />
          </Field>
          <DynamicForm defs={defs} values={values} onChange={setValues} />
          {error && <p className={errBox} role="alert" data-testid="inventory-error">{error}</p>}
        </div>
        <DialogFooter className="gap-3">
          <Button className={btnSecondary} onClick={onClose} data-testid="inventory-cancel-button">Batal</Button>
          <Button className={btnPrimary} onClick={submit} disabled={save.isPending} data-testid="inventory-save-button">{save.isPending ? "Menyimpan..." : "Simpan"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RoomDialog({ room, onClose }: { room: Room | null; onClose: () => void }) {
  const qc = useQueryClient();
  const cats = useOptions("room_categories");
  const [name, setName] = useState(room?.name ?? "");
  const [categoryId, setCategoryId] = useState(room?.category_id ?? "");
  const [note, setNote] = useState(room?.note ?? "");
  const [active, setActive] = useState(room?.active ?? true);
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: (b: RoomIn) => (room ? apiPut<Room>(`/rooms/${room.id}`, b) : apiPost<Room>("/rooms", b)),
    onSuccess: (r) => { refreshInv(qc); toast.success(`Ruangan "${r.name}" berhasil disimpan.`); onClose(); },
    onError: (e) => setError(errorMessage(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-lg" data-testid="room-dialog">
        <DialogHeader><DialogTitle className="text-xl">{room ? "Ubah Ruangan" : "Tambah Ruangan"}</DialogTitle></DialogHeader>
        <div className="flex flex-col gap-4">
          <Field label="Nama Ruangan"><Input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Contoh: Ruang Tidur Oma 2" data-testid="room-name-input" /></Field>
          <Field label="Jenis Ruangan">
            <NativeSelect testid="room-category-select" value={categoryId} onChange={setCategoryId} placeholder="-- Pilih jenis ruangan --" options={(cats.data ?? []).map((c) => ({ value: c.id, label: c.name }))} />
          </Field>
          <Field label="Keterangan" hint="(boleh dikosongkan)">
            <Textarea className="min-h-20 rounded-xl bg-white px-4 py-3 text-base md:text-base" value={note} onChange={(e) => setNote(e.target.value)} data-testid="room-note-input" />
          </Field>
          {room && (
            <Field label="Status">
              <NativeSelect testid="room-active-select" value={active ? "1" : "0"} onChange={(v) => setActive(v === "1")} options={[{ value: "1", label: "Aktif" }, { value: "0", label: "Nonaktif" }]} />
            </Field>
          )}
          {error && <p className={errBox} data-testid="room-error">{error}</p>}
        </div>
        <DialogFooter className="gap-3">
          <Button className={btnSecondary} onClick={onClose} data-testid="room-cancel-button">Batal</Button>
          <Button className={btnPrimary} disabled={save.isPending} data-testid="room-save-button"
            onClick={() => (name.trim() ? save.mutate({ name: name.trim(), category_id: categoryId, note, active }) : setError("Mohon isi nama ruangan."))}>
            Simpan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function Inventaris() {
  const user = useUser();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>("barang");
  const [roomFilter, setRoomFilter] = useState("");
  const [catFilter, setCatFilter] = useState("");
  const [q, setQ] = useState("");
  const [itemDialog, setItemDialog] = useState<{ item: InventoryItem | null } | null>(params.get("tambah") ? { item: null } : null);
  const [roomDialog, setRoomDialog] = useState<{ room: Room | null } | null>(null);
  const [deletingItem, setDeletingItem] = useState<InventoryItem | null>(null);
  const [deletingRoom, setDeletingRoom] = useState<Room | null>(null);
  const [managing, setManaging] = useState(false);
  const ok = can(user, "inventaris", 1);
  const canEdit = can(user, "inventaris", 3);

  const fields = useFields("inventaris");
  const cats = useOptions("inv_categories", true);
  const rooms = useQuery({ queryKey: ["rooms", canEdit], queryFn: () => apiGet<Room[]>(`/rooms${canEdit ? "?include_inactive=true" : ""}`), enabled: ok });
  const qs = buildQuery({ room_id: roomFilter, category_id: catFilter, q: q.trim() });
  const items = useQuery({ queryKey: ["inventory", qs], queryFn: () => apiGet<InventoryItem[]>(`/inventory${qs}`), enabled: ok });

  const removeItem = useMutation({
    mutationFn: (i: InventoryItem) => apiDelete(`/inventory/${i.id}`),
    onSuccess: () => { refreshInv(qc); setDeletingItem(null); toast.success("Barang inventaris berhasil dihapus."); },
    onError: (e) => { setDeletingItem(null); toast.error(errorMessage(e)); },
  });
  const removeRoom = useMutation({
    mutationFn: (r: Room) => apiDelete(`/rooms/${r.id}`),
    onSuccess: () => { refreshInv(qc); setDeletingRoom(null); toast.success("Ruangan berhasil dihapus."); },
    onError: (e) => { setDeletingRoom(null); toast.error(errorMessage(e)); },
  });

  const defs = fields.data ?? [];
  const allRooms = rooms.isError ? [] : rooms.data ?? [];
  const activeRooms = allRooms.filter((r) => r.active);
  const list = items.isError ? [] : items.data ?? [];
  const extra = defs.filter((d) => !d.locked && d.type !== "catatan").slice(0, 3);
  const tabs: { key: Tab; label: string }[] = [
    { key: "barang", label: "Daftar Barang" },
    { key: "ruangan", label: "Ruangan" },
    ...(canEdit ? [{ key: "kategori" as Tab, label: "Kategori" }] : []),
  ];
  const closeItem = () => { setItemDialog(null); if (params.get("tambah")) setParams({}); };

  return (
    <Restricted allowed={ok}>
      <PageHeader
        title="Inventaris Panti"
        subtitle="Barang tetap milik panti di setiap ruangan, termasuk gudang."
        action={
          <div className="flex flex-col gap-2 sm:flex-row">
            {canEdit && (
              <Button className={btnSecondary} onClick={() => setManaging(true)} data-testid="inventory-manage-form-button">
                <SlidersHorizontal className="size-5" /> Atur Formulir
              </Button>
            )}
            {can(user, "inventaris", 2) && (
              <Button className={btnPrimary} onClick={() => setItemDialog({ item: null })} data-testid="inventory-add-button">
                <Plus className="size-5" /> Tambah Barang Inventaris
              </Button>
            )}
          </div>
        }
      />
      <div className={cn("mb-5 grid gap-2", tabs.length === 3 ? "grid-cols-3" : "grid-cols-2")} data-testid="inventory-tabs">
        {tabs.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)} data-testid={`inventory-tab-${t.key}`}
            className={cn("min-h-14 rounded-xl border-2 px-3 text-base font-bold transition-colors duration-150",
              tab === t.key ? "border-[#2E7D5B] bg-[#2E7D5B] text-white" : "border-[#D8E2DC] bg-white text-[#14261C] hover:border-[#2E7D5B]")}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === "barang" && (
        <>
          <Panel className="mb-5 grid gap-3 md:grid-cols-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-[#5C7366]" />
              <Input className={`${inputCls} pl-12`} placeholder="Cari barang..." value={q} onChange={(e) => setQ(e.target.value)} data-testid="inventory-search-input" />
            </div>
            <NativeSelect testid="inventory-room-filter" value={roomFilter} onChange={setRoomFilter} placeholder="Semua ruangan" options={allRooms.map((r) => ({ value: r.id, label: r.name }))} />
            <NativeSelect testid="inventory-category-filter" value={catFilter} onChange={setCatFilter} placeholder="Semua kategori" options={(cats.data ?? []).map((c) => ({ value: c.id, label: c.name }))} />
          </Panel>
          <p className="mb-3 text-base text-[#40594B]" data-testid="inventory-count">{items.isLoading ? "Memuat..." : `${list.length} barang ditemukan.`}</p>
          <div className="flex flex-col gap-3" data-testid="inventory-list">
            {!items.isLoading && list.length === 0 && <EmptyState text="Belum ada barang inventaris." />}
            {list.map((i) => (
              <div key={i.id} className="grid gap-3 rounded-2xl border border-[#D8E2DC] bg-white p-4 sm:p-5 lg:grid-cols-[2fr_1fr_auto] lg:items-center" data-testid={`inventory-row-${i.id}`}>
                <div>
                  <p className="text-lg font-bold" data-testid={`inventory-name-${i.id}`}>{titleOf(defs, i.values)}</p>
                  <p className="text-base text-[#40594B]"><DoorOpen className="mr-1 inline size-4" />{i.room_name} · {i.category_name}</p>
                  {extra.map((d) => i.values[d.id] && <p key={d.id} className="text-base"><span className="text-[#4A6154]">{d.label}: </span>{displayValue(d, i.values[d.id])}</p>)}
                  <p className="text-sm text-[#4A6154]">Diperbarui: {formatDateTime(i.updated_at)}</p>
                </div>
                <p className="text-2xl font-extrabold" data-testid={`inventory-qty-${i.id}`}>{i.quantity} <span className="text-lg font-semibold text-[#40594B]">buah</span></p>
                {canEdit && (
                  <div className="flex flex-wrap gap-2">
                    <Button className={`${btnSecondary} h-11 px-4`} onClick={() => setItemDialog({ item: i })} data-testid={`inventory-edit-${i.id}`}><Pencil className="size-5" /> Ubah</Button>
                    <Button className={delBtn} onClick={() => setDeletingItem(i)} data-testid={`inventory-delete-${i.id}`}><Trash2 className="size-5" /> Hapus</Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {tab === "ruangan" && (
        <>
          {canEdit && (
            <Button className={`${btnPrimary} mb-4`} onClick={() => setRoomDialog({ room: null })} data-testid="room-add-button"><Plus className="size-5" /> Tambah Ruangan</Button>
          )}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" data-testid="room-list">
            {allRooms.length === 0 && !rooms.isLoading && <EmptyState text="Belum ada ruangan." />}
            {allRooms.map((r) => (
              <div key={r.id} className={cn("flex flex-col gap-3 rounded-2xl border border-[#D8E2DC] bg-white p-5", !r.active && "bg-[#F4F7F5]")} data-testid={`room-row-${r.id}`}>
                <div>
                  <p className="text-lg font-bold">{r.name} {!r.active && <span className="text-sm font-semibold text-[#5C7366]">(Nonaktif)</span>}</p>
                  <p className="text-base text-[#40594B]">{r.category_name}</p>
                  {r.note && <p className="text-sm text-[#4A6154]">{r.note}</p>}
                  <p className="mt-1 text-base font-semibold" data-testid={`room-count-${r.id}`}>{r.item_count} jenis barang · {r.total_quantity} buah</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button className={`${btnSecondary} h-11 px-4`} onClick={() => { setRoomFilter(r.id); setTab("barang"); }} data-testid={`room-view-${r.id}`}>Lihat Barang</Button>
                  {canEdit && <Button className={`${btnSecondary} h-11 px-4`} onClick={() => setRoomDialog({ room: r })} data-testid={`room-edit-${r.id}`}><Pencil className="size-4" /> Ubah</Button>}
                  {canEdit && r.item_count === 0 && <Button className={delBtn} onClick={() => setDeletingRoom(r)} data-testid={`room-delete-${r.id}`}><Trash2 className="size-4" /> Hapus</Button>}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === "kategori" && canEdit && (
        <div className="flex flex-col gap-6">
          <OptionManager kind="inv_categories" label="Kategori Inventaris" help="Kategori aktif muncul di formulir barang inventaris." />
          <OptionManager kind="room_categories" label="Jenis Ruangan" help="Jenis ruangan aktif muncul saat menambah ruangan baru." />
        </div>
      )}

      {itemDialog && defs.length > 0 && (
        <ItemDialog defs={defs} rooms={itemDialog.item ? allRooms : activeRooms} item={itemDialog.item} defaultRoom={roomFilter} onClose={closeItem} />
      )}
      {roomDialog && <RoomDialog room={roomDialog.room} onClose={() => setRoomDialog(null)} />}
      {managing && <FieldManager entity="inventaris" title="Inventaris" onClose={() => setManaging(false)} />}
      <ConfirmDialog open={deletingItem !== null} onOpenChange={(o) => !o && setDeletingItem(null)} title="Hapus barang inventaris ini?"
        description={`"${deletingItem ? titleOf(defs, deletingItem.values) : ""}" akan dihapus dan tidak bisa dikembalikan.`}
        onConfirm={() => deletingItem && removeItem.mutate(deletingItem)} pending={removeItem.isPending} />
      <ConfirmDialog open={deletingRoom !== null} onOpenChange={(o) => !o && setDeletingRoom(null)} title="Hapus ruangan ini?"
        description={`Ruangan "${deletingRoom?.name ?? ""}" akan dihapus.`}
        onConfirm={() => deletingRoom && removeRoom.mutate(deletingRoom)} pending={removeRoom.isPending} />
    </Restricted>
  );
}
