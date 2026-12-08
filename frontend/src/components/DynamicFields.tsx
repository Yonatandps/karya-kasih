import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Lock, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog, Field, NativeSelect, btnPrimary, btnSecondary, inputCls } from "@/components/common";
import { apiDelete, apiGet, apiPost, apiPut } from "@/lib/api";
import { errorMessage, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Entity, FieldDef, FieldDefIn, FieldType } from "@/lib/types";

export const FIELD_TYPE_LABEL: Record<FieldType, string> = {
  teks: "Tulisan singkat",
  catatan: "Tulisan panjang",
  tanggal: "Tanggal",
  angka: "Angka",
  telepon: "Nomor telepon",
  pilihan: "Pilihan (daftar)",
};

const taCls = "min-h-20 rounded-xl bg-white px-4 py-3 text-base md:text-base";

export const useFields = (entity: Entity) =>
  useQuery({ queryKey: ["fields", entity], queryFn: () => apiGet<FieldDef[]>(`/fields/${entity}`) });

export const titleOf = (defs: FieldDef[], values: Record<string, string>) => {
  const t = defs.find((d) => d.locked) ?? defs[0];
  return (t && values[t.id]) || "(tanpa nama)";
};

export const displayValue = (def: FieldDef, v: string | undefined) =>
  !v ? "-" : def.type === "tanggal" ? formatDate(v) : v;

export function missingRequired(defs: FieldDef[], values: Record<string, string>): string {
  const miss = defs.find((d) => d.required && !(values[d.id] ?? "").trim());
  return miss ? `Mohon isi "${miss.label}".` : "";
}

export function DynamicForm({ defs, values, onChange }: {
  defs: FieldDef[];
  values: Record<string, string>;
  onChange: (v: Record<string, string>) => void;
}) {
  const set = (id: string, v: string) => onChange({ ...values, [id]: v });
  return (
    <div className="flex flex-col gap-4" data-testid="dynamic-form">
      {defs.map((d) => {
        const v = values[d.id] ?? "";
        const tid = `dyn-field-${d.id}`;
        let input;
        if (d.type === "catatan") input = <Textarea className={taCls} value={v} onChange={(e) => set(d.id, e.target.value)} data-testid={tid} />;
        else if (d.type === "tanggal") input = <Input type="date" className={inputCls} value={v} onChange={(e) => set(d.id, e.target.value)} data-testid={tid} />;
        else if (d.type === "pilihan" && d.options.length <= 4)
          input = (
            <div className="flex flex-wrap gap-2" data-testid={tid}>
              {d.options.map((o) => (
                <button
                  key={o}
                  type="button"
                  onClick={() => set(d.id, v === o ? "" : o)}
                  aria-pressed={v === o}
                  data-testid={`${tid}-option-${o}`}
                  className={cn(
                    "min-h-12 rounded-xl border-2 px-4 text-base font-semibold transition-colors duration-150",
                    v === o ? "border-[#2E7D5B] bg-[#E8F5E9] text-[#1B5E3C]" : "border-[#D8E2DC] bg-white hover:border-[#2E7D5B]",
                  )}
                >
                  {o}
                </button>
              ))}
            </div>
          );
        else if (d.type === "pilihan")
          input = <NativeSelect testid={tid} value={v} onChange={(x) => set(d.id, x)} placeholder="-- Pilih --" options={d.options.map((o) => ({ value: o, label: o }))} />;
        else
          input = (
            <Input
              className={inputCls}
              type={d.type === "telepon" ? "tel" : "text"}
              inputMode={d.type === "angka" ? "decimal" : d.type === "telepon" ? "tel" : undefined}
              value={v}
              onChange={(e) => set(d.id, e.target.value)}
              data-testid={tid}
            />
          );
        return (
          <Field key={d.id} label={d.label} hint={d.required ? "(wajib)" : "(boleh dikosongkan)"}>
            {input}
          </Field>
        );
      })}
    </div>
  );
}

function FieldEditor({ initial, locked, onCancel, onSave, pending }: {
  initial: FieldDefIn;
  locked?: boolean;
  onCancel?: () => void;
  onSave: (v: FieldDefIn) => void;
  pending?: boolean;
}) {
  const [label, setLabel] = useState(initial.label);
  const [type, setType] = useState<FieldType>(initial.type);
  const [options, setOptions] = useState(initial.options.join("\n"));
  const [required, setRequired] = useState(initial.required);
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-[#D8E2DC] bg-[#F9FBFA] p-4" data-testid="field-editor">
      <Field label="Nama Isian">
        <Input className={inputCls} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Contoh: Golongan Darah" data-testid="field-editor-label-input" />
      </Field>
      {!locked && (
        <>
          <Field label="Jenis Isian">
            <NativeSelect testid="field-editor-type-select" value={type} onChange={(v) => setType(v as FieldType)}
              options={Object.entries(FIELD_TYPE_LABEL).map(([value, label]) => ({ value, label }))} />
          </Field>
          {type === "pilihan" && (
            <Field label="Daftar Pilihan" hint="(satu pilihan per baris)">
              <Textarea className={taCls} value={options} onChange={(e) => setOptions(e.target.value)} placeholder={"Aktif\nKeluar"} data-testid="field-editor-options-input" />
            </Field>
          )}
          <label className="flex min-h-12 cursor-pointer items-center gap-3 text-base font-semibold">
            <input type="checkbox" className="size-6 accent-[#2E7D5B]" checked={required} onChange={(e) => setRequired(e.target.checked)} data-testid="field-editor-required-checkbox" />
            Wajib diisi
          </label>
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {onCancel && <Button className={btnSecondary} onClick={onCancel} data-testid="field-editor-cancel-button">Batal</Button>}
        <Button
          className={btnPrimary}
          disabled={pending || !label.trim()}
          onClick={() => onSave({ label: label.trim(), type, required, options: options.split("\n").map((o) => o.trim()).filter(Boolean) })}
          data-testid="field-editor-save-button"
        >
          Simpan Isian
        </Button>
      </div>
    </div>
  );
}

export function FieldManager({ entity, title, onClose }: { entity: Entity; title: string; onClose: () => void }) {
  const qc = useQueryClient();
  const fields = useFields(entity);
  const [adding, setAdding] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<FieldDef | null>(null);
  const [error, setError] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: ["fields", entity] });
  const fail = (e: unknown) => setError(errorMessage(e));

  const add = useMutation({
    mutationFn: (b: FieldDefIn) => apiPost<FieldDef>(`/fields/${entity}`, b),
    onSuccess: (f) => { refresh(); setAdding(false); setError(""); toast.success(`Isian "${f.label}" berhasil ditambahkan.`); },
    onError: fail,
  });
  const update = useMutation({
    mutationFn: ({ id, b }: { id: string; b: FieldDefIn }) => apiPut<FieldDef>(`/fields/${entity}/${id}`, b),
    onSuccess: () => { refresh(); setEditId(null); setError(""); toast.success("Isian berhasil disimpan."); },
    onError: fail,
  });
  const move = useMutation({
    mutationFn: ({ id, direction }: { id: string; direction: "up" | "down" }) => apiPost<FieldDef[]>(`/fields/${entity}/${id}/move`, { direction }),
    onSuccess: refresh,
    onError: fail,
  });
  const remove = useMutation({
    mutationFn: (id: string) => apiDelete(`/fields/${entity}/${id}`),
    onSuccess: () => { refresh(); setDeleting(null); toast.success("Isian berhasil dihapus dari formulir."); },
    onError: (e) => { setDeleting(null); fail(e); },
  });

  const defs = fields.data ?? [];
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-2xl" data-testid="field-manager-dialog">
        <DialogHeader><DialogTitle className="text-xl">Atur Formulir {title}</DialogTitle></DialogHeader>
        <p className="text-base text-[#40594B]">Tambah, ubah, urutkan, atau hapus isian. Perubahan langsung berlaku pada formulir.</p>
        {error && <p className="rounded-xl bg-[#FEE2E2] px-4 py-3 text-base text-[#991B1B]" data-testid="field-manager-error">{error}</p>}
        <div className="flex flex-col gap-2" data-testid="field-manager-list">
          {defs.map((d, i) =>
            editId === d.id ? (
              <FieldEditor key={d.id} initial={d} locked={d.locked} onCancel={() => setEditId(null)} pending={update.isPending}
                onSave={(b) => update.mutate({ id: d.id, b })} />
            ) : (
              <div key={d.id} className="flex flex-col gap-2 rounded-xl border border-[#E3EBE6] bg-white p-3 sm:flex-row sm:items-center" data-testid={`field-row-${d.id}`}>
                <div className="flex-1">
                  <p className="flex items-center gap-2 text-base font-bold">
                    {d.label}
                    {d.locked && <Lock className="size-4 text-[#5C7366]" aria-label="Isian utama" />}
                  </p>
                  <p className="text-sm text-[#4A6154]">
                    {FIELD_TYPE_LABEL[d.type]}{d.required ? " · wajib" : ""}{d.type === "pilihan" ? ` · ${d.options.join(", ")}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button className={`${btnSecondary} h-11 px-3`} disabled={i === 0} onClick={() => move.mutate({ id: d.id, direction: "up" })} aria-label="Pindah ke atas" data-testid={`field-up-${d.id}`}><ArrowUp className="size-5" /></Button>
                  <Button className={`${btnSecondary} h-11 px-3`} disabled={i === defs.length - 1} onClick={() => move.mutate({ id: d.id, direction: "down" })} aria-label="Pindah ke bawah" data-testid={`field-down-${d.id}`}><ArrowDown className="size-5" /></Button>
                  <Button className={`${btnSecondary} h-11 px-4`} onClick={() => setEditId(d.id)} data-testid={`field-edit-${d.id}`}><Pencil className="size-4" /> Ubah</Button>
                  {!d.locked && (
                    <Button className="h-11 rounded-xl border border-[#F3B4B4] bg-white px-4 text-base font-semibold text-[#B91C1C] hover:bg-[#FEE2E2]" onClick={() => setDeleting(d)} data-testid={`field-delete-${d.id}`}>
                      <Trash2 className="size-4" /> Hapus
                    </Button>
                  )}
                </div>
              </div>
            ),
          )}
        </div>
        {adding ? (
          <FieldEditor initial={{ label: "", type: "teks", options: [], required: false }} onCancel={() => setAdding(false)} pending={add.isPending} onSave={(b) => add.mutate(b)} />
        ) : (
          <Button className={btnPrimary} onClick={() => setAdding(true)} data-testid="field-add-button"><Plus className="size-5" /> Tambah Isian Baru</Button>
        )}
        <DialogFooter><Button className={btnSecondary} onClick={onClose} data-testid="field-manager-close-button">Selesai</Button></DialogFooter>
        <ConfirmDialog
          open={deleting !== null}
          onOpenChange={(o) => !o && setDeleting(null)}
          title="Hapus isian ini?"
          description={`Isian "${deleting?.label ?? ""}" akan dihapus dari formulir dan tidak ditampilkan lagi.`}
          onConfirm={() => deleting && remove.mutate(deleting.id)}
          pending={remove.isPending}
        />
      </DialogContent>
    </Dialog>
  );
}
