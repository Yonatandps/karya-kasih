import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Eye, Pencil, Plus, Search, SlidersHorizontal, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog, EmptyState, PageHeader, Panel, Restricted, btnPrimary, btnSecondary, inputCls } from "@/components/common";
import { DynamicForm, FieldManager, displayValue, missingRequired, titleOf, useFields } from "@/components/DynamicFields";
import { apiDelete, apiGet, apiPost, apiPut } from "@/lib/api";
import { buildQuery, errorMessage, formatDateTime } from "@/lib/format";
import { can, useUser } from "@/lib/queries";
import type { FieldDef, Person, PersonIn } from "@/lib/types";

type PeopleEntity = "oma" | "pengurus" | "karyawan";
const STATUS_CLS: Record<string, string> = {
  aktif: "bg-[#DCFCE7] text-[#166534]", keluar: "bg-[#E9EFEA] text-[#40594B]", meninggal: "bg-[#E5E7EB] text-[#374151]",
};

function PersonDialog({ entity, singular, defs, person, onClose }: {
  entity: PeopleEntity; singular: string; defs: FieldDef[]; person: Person | null; onClose: () => void;
}) {
  const qc = useQueryClient();
  const [values, setValues] = useState<Record<string, string>>(person?.values ?? {});
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: (b: PersonIn) => (person ? apiPut<Person>(`/people/${entity}/${person.id}`, b) : apiPost<Person>(`/people/${entity}`, b)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["people", entity] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success(person ? `Data ${singular} berhasil diperbarui.` : `Data ${singular} berhasil disimpan.`);
      onClose();
    },
    onError: (e) => setError(errorMessage(e)),
  });
  const submit = () => {
    const miss = missingRequired(defs, values);
    if (miss) return setError(miss);
    save.mutate({ values });
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-lg" data-testid="person-dialog">
        <DialogHeader><DialogTitle className="text-xl">{person ? `Ubah Data ${singular}` : `Tambah Data ${singular}`}</DialogTitle></DialogHeader>
        <DynamicForm defs={defs} values={values} onChange={setValues} />
        {error && <p className="rounded-xl bg-[#FEE2E2] px-4 py-3 text-base text-[#991B1B]" role="alert" data-testid="person-error">{error}</p>}
        <DialogFooter className="gap-3">
          <Button className={btnSecondary} onClick={onClose} data-testid="person-cancel-button">Batal</Button>
          <Button className={btnPrimary} onClick={submit} disabled={save.isPending} data-testid="person-save-button">{save.isPending ? "Menyimpan..." : "Simpan"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DetailDialog({ defs, person, onClose }: { defs: FieldDef[]; person: Person; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-lg" data-testid="person-detail-dialog">
        <DialogHeader><DialogTitle className="text-xl">{titleOf(defs, person.values)}</DialogTitle></DialogHeader>
        <dl className="flex flex-col divide-y divide-[#E3EBE6]">
          {defs.map((d) => (
            <div key={d.id} className="flex flex-col gap-0.5 py-2 sm:flex-row sm:justify-between sm:gap-4">
              <dt className="text-sm text-[#4A6154]">{d.label}</dt>
              <dd className="text-base font-semibold whitespace-pre-line sm:text-right">{displayValue(d, person.values[d.id])}</dd>
            </div>
          ))}
          <div className="flex flex-col gap-0.5 py-2 sm:flex-row sm:justify-between sm:gap-4">
            <dt className="text-sm text-[#4A6154]">Dicatat oleh</dt>
            <dd className="text-base sm:text-right">{person.created_by_name} · {formatDateTime(person.created_at)}</dd>
          </div>
        </dl>
        <DialogFooter><Button className={btnSecondary} onClick={onClose} data-testid="person-detail-close-button">Tutup</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function DataOrang({ entity, title, singular }: { entity: PeopleEntity; title: string; singular: string }) {
  const user = useUser();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const fields = useFields(entity);
  const [q, setQ] = useState("");
  const list = useQuery({
    queryKey: ["people", entity, q.trim()],
    queryFn: () => apiGet<Person[]>(`/people/${entity}${buildQuery({ q: q.trim() })}`),
    enabled: can(user, entity, 1),
  });
  const [editing, setEditing] = useState<{ person: Person | null } | null>(params.get("tambah") ? { person: null } : null);
  const [detail, setDetail] = useState<Person | null>(null);
  const [deleting, setDeleting] = useState<Person | null>(null);
  const [managing, setManaging] = useState(false);

  const remove = useMutation({
    mutationFn: (p: Person) => apiDelete(`/people/${entity}/${p.id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["people", entity] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); setDeleting(null); toast.success("Data berhasil dihapus."); },
    onError: (e) => { setDeleting(null); toast.error(errorMessage(e)); },
  });

  const defs = fields.data ?? [];
  const title_ = defs.find((d) => d.locked) ?? defs[0];
  const shown = defs.filter((d) => d.id !== title_?.id && d.type !== "catatan").slice(0, 4);
  const people = list.isError ? [] : list.data ?? [];
  const closeEditor = () => { setEditing(null); if (params.get("tambah")) setParams({}); };

  return (
    <Restricted allowed={can(user, entity, 1)}>
      <PageHeader
        title={title}
        subtitle={`${people.length} data tercatat.`}
        action={
          <div className="flex flex-col gap-2 sm:flex-row">
            {can(user, entity, 3) && (
              <Button className={btnSecondary} onClick={() => setManaging(true)} data-testid={`${entity}-manage-form-button`}>
                <SlidersHorizontal className="size-5" /> Atur Formulir
              </Button>
            )}
            {can(user, entity, 2) && (
              <Button className={btnPrimary} onClick={() => setEditing({ person: null })} data-testid={`${entity}-add-button`}>
                <Plus className="size-5" /> Tambah Data {singular}
              </Button>
            )}
          </div>
        }
      />
      <Panel className="mb-5">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-[#5C7366]" />
          <Input className={`${inputCls} pl-12`} placeholder={`Cari data ${singular.toLowerCase()}...`} value={q} onChange={(e) => setQ(e.target.value)} data-testid={`${entity}-search-input`} />
        </div>
      </Panel>
      <div className="flex flex-col gap-3" data-testid={`${entity}-list`}>
        {list.isLoading && <div className="h-24 animate-pulse rounded-2xl bg-white" />}
        {!list.isLoading && people.length === 0 && <EmptyState text={`Belum ada data ${singular.toLowerCase()}.`} />}
        {people.map((p) => (
          <div key={p.id} className="flex flex-col gap-3 rounded-2xl border border-[#D8E2DC] bg-white p-4 sm:p-5 lg:flex-row lg:items-center" data-testid={`person-row-${p.id}`}>
            <div className="flex-1">
              <p className="text-lg font-bold" data-testid={`person-name-${p.id}`}>{titleOf(defs, p.values)}</p>
              <div className="mt-1 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                {shown.map((d) =>
                  d.type === "pilihan" && p.values[d.id] ? (
                    <p key={d.id} className="text-base">
                      <span className="text-[#4A6154]">{d.label}: </span>
                      <span className={`rounded-full px-3 py-0.5 text-sm font-semibold ${STATUS_CLS[p.values[d.id].toLowerCase()] ?? "bg-[#E8F5E9] text-[#1B5E3C]"}`}>{p.values[d.id]}</span>
                    </p>
                  ) : (
                    <p key={d.id} className="text-base"><span className="text-[#4A6154]">{d.label}: </span>{displayValue(d, p.values[d.id])}</p>
                  ),
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button className={`${btnSecondary} h-11 px-4`} onClick={() => setDetail(p)} data-testid={`person-detail-${p.id}`}><Eye className="size-5" /> Detail</Button>
              {can(user, entity, 3) && (
                <>
                  <Button className={`${btnSecondary} h-11 px-4`} onClick={() => setEditing({ person: p })} data-testid={`person-edit-${p.id}`}><Pencil className="size-5" /> Ubah</Button>
                  <Button className="h-11 rounded-xl border border-[#F3B4B4] bg-white px-4 text-base font-semibold text-[#B91C1C] hover:bg-[#FEE2E2]" onClick={() => setDeleting(p)} data-testid={`person-delete-${p.id}`}>
                    <Trash2 className="size-5" /> Hapus
                  </Button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>

      {editing && defs.length > 0 && <PersonDialog entity={entity} singular={singular} defs={defs} person={editing.person} onClose={closeEditor} />}
      {detail && <DetailDialog defs={defs} person={detail} onClose={() => setDetail(null)} />}
      {managing && <FieldManager entity={entity} title={title} onClose={() => setManaging(false)} />}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Hapus data ${singular.toLowerCase()} ini?`}
        description={`Data "${deleting ? titleOf(defs, deleting.values) : ""}" akan dihapus dan tidak bisa dikembalikan.`}
        onConfirm={() => deleting && remove.mutate(deleting)}
        pending={remove.isPending}
      />
    </Restricted>
  );
}
