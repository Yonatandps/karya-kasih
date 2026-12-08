import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Pencil, Plus, ShieldCheck, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog, Field, NativeSelect, PageHeader, Panel, Restricted, btnPrimary, btnSecondary, inputCls } from "@/components/common";
import { apiDelete, apiGet, apiPost, apiPut } from "@/lib/api";
import { errorMessage, formatDateTime } from "@/lib/format";
import { can, useOptions, useUser } from "@/lib/queries";
import { cn } from "@/lib/utils";
import type { Module, OptionItem, OptionKind, Perms, RoleIn, RoleOut, User, UserAdmin, UserCreate, UserUpdate } from "@/lib/types";

const errBox = "rounded-xl bg-[#FEE2E2] px-4 py-3 text-base text-[#991B1B]";

export function OptionManager({ kind, label, help }: { kind: OptionKind; label: string; help: string }) {
  const qc = useQueryClient();
  const list = useOptions(kind, true);
  const [name, setName] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [error, setError] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: ["options", kind] });

  const add = useMutation({
    mutationFn: () => apiPost<OptionItem>(`/options/${kind}`, { name: name.trim() }),
    onSuccess: (o) => { refresh(); setName(""); setError(""); toast.success(`${label} "${o.name}" berhasil ditambahkan.`); },
    onError: (e) => setError(errorMessage(e)),
  });
  const update = useMutation({
    mutationFn: (o: OptionItem) => apiPut<OptionItem>(`/options/${kind}/${o.id}`, { name: o.name, active: o.active }),
    onSuccess: (o) => { refresh(); setEditId(null); setError(""); toast.success(`${label} "${o.name}" berhasil disimpan.`); },
    onError: (e) => setError(errorMessage(e)),
  });

  return (
    <Panel>
      <h2 className="text-xl font-bold">Daftar {label}</h2>
      <p className="mb-4 text-base text-[#40594B]">{help}</p>
      <form
        className="mb-5 flex flex-col gap-3 sm:flex-row"
        onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return setError(`Mohon isi nama ${label.toLowerCase()}.`); add.mutate(); }}
      >
        <Input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder={`Nama ${label.toLowerCase()} baru`} data-testid={`option-${kind}-new-input`} />
        <Button type="submit" className={btnPrimary} disabled={add.isPending} data-testid={`option-${kind}-add-button`}>
          <Plus className="size-5" /> Tambah
        </Button>
      </form>
      {error && <p className={`${errBox} mb-4`} data-testid={`option-${kind}-error`}>{error}</p>}
      <div className="flex flex-col gap-2" data-testid={`option-${kind}-list`}>
        {(list.data ?? []).map((o) => (
          <div key={o.id} data-testid={`option-row-${o.id}`} className={cn("flex flex-col gap-3 rounded-xl border border-[#E3EBE6] p-3 sm:flex-row sm:items-center", !o.active && "bg-[#F4F7F5]")}>
            {editId === o.id ? (
              <>
                <Input className={inputCls} value={editName} onChange={(e) => setEditName(e.target.value)} data-testid={`option-edit-input-${o.id}`} autoFocus />
                <div className="flex gap-2">
                  <Button className={btnSecondary} onClick={() => setEditId(null)} data-testid={`option-edit-cancel-${o.id}`}>Batal</Button>
                  <Button className={btnPrimary} onClick={() => editName.trim() && update.mutate({ ...o, name: editName.trim() })} data-testid={`option-edit-save-${o.id}`}>Simpan</Button>
                </div>
              </>
            ) : (
              <>
                <div className="flex flex-1 items-center gap-3">
                  <span className={cn("text-base font-semibold", !o.active && "text-[#5C7366] line-through")}>{o.name}</span>
                  <span className={cn("rounded-full px-3 py-0.5 text-sm font-semibold", o.active ? "bg-[#DCFCE7] text-[#166534]" : "bg-[#E9EFEA] text-[#40594B]")} data-testid={`option-status-${o.id}`}>
                    {o.active ? "Aktif" : "Nonaktif"}
                  </span>
                </div>
                <div className="flex gap-2">
                  <Button className={`${btnSecondary} h-11 px-4`} onClick={() => { setEditId(o.id); setEditName(o.name); }} data-testid={`option-edit-${o.id}`}>
                    <Pencil className="size-4" /> Ubah
                  </Button>
                  <Button className={`${btnSecondary} h-11 px-4`} onClick={() => update.mutate({ ...o, active: !o.active })} data-testid={`option-toggle-${o.id}`}>
                    {o.active ? "Nonaktifkan" : "Aktifkan Kembali"}
                  </Button>
                </div>
              </>
            )}
          </div>
        ))}
      </div>
    </Panel>
  );
}

function UserDialog({ user, onClose }: { user: User | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [username, setUsername] = useState(user?.username ?? "");
  const [fullName, setFullName] = useState(user?.full_name ?? "");
  const roles = useQuery({ queryKey: ["roles"], queryFn: () => apiGet<RoleOut[]>("/roles") });
  const [roleId, setRoleId] = useState(user?.role_id ?? "");
  const [active, setActive] = useState(user?.active ?? true);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const save = useMutation({
    mutationFn: () =>
      user
        ? apiPut<User>(`/users/${user.id}`, { username: username.trim(), full_name: fullName.trim(), role_id: roleId || null, active, password: password || null } satisfies UserUpdate)
        : apiPost<User>("/users", { username: username.trim(), full_name: fullName.trim(), password, role_id: roleId } satisfies UserCreate),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["users"] }); toast.success(user ? "Akun berhasil diperbarui." : "Akun baru berhasil dibuat."); onClose(); },
    onError: (e) => setError(errorMessage(e)),
  });

  const submit = () => {
    setError("");
    if (username.trim().length < 3) return setError("Nama pengguna minimal 3 huruf.");
    if (!fullName.trim()) return setError("Mohon isi nama lengkap.");
    if (!user && password.length < 4) return setError("Kata sandi minimal 4 karakter.");
    if (user && password && password.length < 4) return setError("Kata sandi minimal 4 karakter.");
    if (!roleId && (!user || active)) return setError("Mohon pilih peran untuk akun ini.");
    save.mutate();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg" data-testid="user-dialog">
        <DialogHeader><DialogTitle className="text-xl">{user ? "Ubah Akun" : "Tambah Akun Baru"}</DialogTitle></DialogHeader>
        <div className="flex flex-col gap-4">
          <Field label="Nama Pengguna" hint="(untuk masuk, tanpa spasi)">
            <Input className={inputCls} value={username} autoCapitalize="none" onChange={(e) => setUsername(e.target.value)} data-testid="user-username-input" />
          </Field>
          <Field label="Nama Lengkap"><Input className={inputCls} value={fullName} onChange={(e) => setFullName(e.target.value)} data-testid="user-fullname-input" /></Field>
          <Field label={user ? "Kata Sandi Baru" : "Kata Sandi"} hint={user ? "(kosongkan jika tidak diganti)" : undefined}>
            <Input className={inputCls} type="text" value={password} onChange={(e) => setPassword(e.target.value)} data-testid="user-password-input" />
          </Field>
          <Field label="Peran / Hak Akses">
            <NativeSelect testid="user-role-select" value={roleId} onChange={setRoleId} placeholder="-- Pilih peran --" options={(roles.data ?? []).map((r) => ({ value: r.id, label: r.name }))} />
          </Field>
          {user && (
            <Field label="Status Akun">
              <NativeSelect testid="user-active-select" value={active ? "1" : "0"} onChange={(v) => setActive(v === "1")} options={[{ value: "1", label: "Aktif" }, { value: "0", label: "Nonaktif" }]} />
            </Field>
          )}
          {error && <p className={errBox} data-testid="user-error">{error}</p>}
        </div>
        <DialogFooter className="gap-3">
          <Button className={btnSecondary} onClick={onClose} data-testid="user-cancel-button">Batal</Button>
          <Button className={btnPrimary} onClick={submit} disabled={save.isPending} data-testid="user-save-button">{save.isPending ? "Menyimpan..." : "Simpan"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function UserManager() {
  const me = useUser();
  const qc = useQueryClient();
  const users = useQuery({ queryKey: ["users"], queryFn: () => apiGet<UserAdmin[]>("/users") });
  const [dialog, setDialog] = useState<{ user: User | null } | null>(null);
  const [deleting, setDeleting] = useState<UserAdmin | null>(null);
  const remove = useMutation({
    mutationFn: (u: UserAdmin) => apiDelete(`/users/${u.id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["users"] }); toast.success("Akun berhasil dihapus."); setDeleting(null); },
    onError: (e) => { setDeleting(null); toast.error(errorMessage(e)); },
  });
  return (
    <Panel>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold">Daftar Pengguna</h2>
          <p className="text-base text-[#40594B]">Tambah dan kelola akun, lalu pilih perannya.</p>
        </div>
        <Button className={btnPrimary} onClick={() => setDialog({ user: null })} data-testid="user-add-button">
          <UserPlus className="size-5" /> Tambah Akun
        </Button>
      </div>
      <div className="flex flex-col gap-2" data-testid="user-list">
        {(users.data ?? []).map((u) => (
          <div key={u.id} data-testid={`user-row-${u.id}`} className={cn("flex flex-col gap-3 rounded-xl border border-[#E3EBE6] p-4 sm:flex-row sm:items-center", !u.active && "bg-[#F4F7F5]")}>
            <div className="flex-1">
              <p className="text-base font-bold">{u.full_name} {u.id === me.id && <span className="font-normal text-[#4A6154]">(Anda)</span>}</p>
              <p className="text-sm text-[#4A6154]">Nama pengguna: {u.username}</p>
              <p className="text-sm text-[#4A6154]" data-testid={`user-meta-${u.id}`}>
                Terakhir masuk: {u.last_login_at ? formatDateTime(u.last_login_at) : "belum pernah"} · {u.record_count} catatan dibuat
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#E8F5E9] px-3 py-1 text-sm font-semibold text-[#1B5E3C]">{u.role_name}</span>
              <span className={cn("rounded-full px-3 py-1 text-sm font-semibold", u.active ? "bg-[#DCFCE7] text-[#166534]" : "bg-[#FEE2E2] text-[#991B1B]")}>{u.active ? "Aktif" : "Nonaktif"}</span>
              <Button className={`${btnSecondary} h-11 px-4`} onClick={() => setDialog({ user: u })} data-testid={`user-edit-${u.id}`}>
                <Pencil className="size-4" /> Ubah
              </Button>
              {u.id !== me.id && (
                <Button className="h-11 rounded-xl border border-[#F3B4B4] bg-white px-4 text-base font-semibold text-[#B91C1C] hover:bg-[#FEE2E2]" onClick={() => setDeleting(u)} data-testid={`user-delete-${u.id}`}>
                  <Trash2 className="size-4" /> Hapus
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
      {dialog && <UserDialog user={dialog.user} onClose={() => setDialog(null)} />}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Hapus akun ini?"
        description={`Akun "${deleting?.full_name ?? ""}" akan dihapus dan tidak bisa masuk lagi. Catatan yang pernah dibuat tetap tersimpan dengan namanya. Jika hanya ingin menghentikan sementara, pilih Ubah lalu Nonaktif.`}
        onConfirm={() => deleting && remove.mutate(deleting)}
        pending={remove.isPending}
      />
    </Panel>
  );
}

export const MODULE_INFO: { key: Module; label: string; max: number }[] = [
  { key: "barang", label: "Barang & Stok (masuk, keluar, stok, riwayat)", max: 3 },
  { key: "sumbangan", label: "Sumbangan", max: 3 },
  { key: "inventaris", label: "Inventaris Panti", max: 3 },
  { key: "oma", label: "Data Oma", max: 3 },
  { key: "pengurus", label: "Data Pengurus", max: 3 },
  { key: "karyawan", label: "Data Karyawan", max: 3 },
  { key: "laporan", label: "Laporan (cetak & unduh)", max: 1 },
];
const LEVELS = ["Tidak ada", "Lihat saja", "Boleh mengisi", "Ubah & hapus"];
const levelLabel = (m: { max: number }, l: number) => (m.max === 1 && l === 1 ? "Lihat & unduh" : LEVELS[l]);

function RoleDialog({ role, onClose }: { role: RoleOut | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState(role?.name ?? "");
  const [perms, setPerms] = useState<Perms>(role?.perms ?? {});
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: (b: RoleIn) => (role ? apiPut<RoleOut>(`/roles/${role.id}`, b) : apiPost<RoleOut>("/roles", b)),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["roles"] });
      qc.invalidateQueries({ queryKey: ["users"] });
      qc.invalidateQueries({ queryKey: ["me"] });
      toast.success(`Peran "${r.name}" berhasil disimpan.`);
      onClose();
    },
    onError: (e) => setError(errorMessage(e)),
  });
  const locked = !!role?.is_ketua;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-3xl" data-testid="role-dialog">
        <DialogHeader><DialogTitle className="text-xl">{role ? "Ubah Peran" : "Tambah Peran Baru"}</DialogTitle></DialogHeader>
        <div className="flex flex-col gap-4">
          <Field label="Nama Peran"><Input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Contoh: Admin Dapur" data-testid="role-name-input" /></Field>
          {locked ? (
            <p className="rounded-xl bg-[#E8F5E9] px-4 py-3 text-base font-semibold text-[#1B5E3C]">Ketua selalu memiliki akses penuh ke semua menu, termasuk mengatur akun dan peran.</p>
          ) : (
            <div className="flex flex-col gap-3" data-testid="role-perms">
              <p className="text-base font-semibold">Centang akses untuk setiap menu:</p>
              {MODULE_INFO.map((m) => (
                <div key={m.key} className="rounded-xl border border-[#E3EBE6] p-3" data-testid={`role-perm-${m.key}`}>
                  <p className="mb-2 text-base font-bold">{m.label}</p>
                  <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                    {Array.from({ length: m.max + 1 }, (_, l) => l).map((l) => {
                      const active = (perms[m.key] ?? 0) === l;
                      return (
                        <button key={l} type="button" onClick={() => setPerms({ ...perms, [m.key]: l })} aria-pressed={active}
                          data-testid={`role-perm-${m.key}-${l}`}
                          className={cn("min-h-12 rounded-xl border-2 px-3 text-base font-semibold transition-colors duration-150",
                            active ? (l === 0 ? "border-[#9FB3A7] bg-[#E9EFEA] text-[#14261C]" : "border-[#2E7D5B] bg-[#E8F5E9] text-[#1B5E3C]") : "border-[#D8E2DC] bg-white hover:border-[#2E7D5B]")}>
                          {levelLabel(m, l)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              <p className="text-sm text-[#4A6154]">"Boleh mengisi" sudah termasuk melihat. "Ubah & hapus" sudah termasuk mengisi, serta mengatur kategori/formulir menu tersebut.</p>
            </div>
          )}
          {error && <p className={errBox} data-testid="role-error">{error}</p>}
        </div>
        <DialogFooter className="gap-3">
          <Button className={btnSecondary} onClick={onClose} data-testid="role-cancel-button">Batal</Button>
          <Button className={btnPrimary} disabled={save.isPending} data-testid="role-save-button"
            onClick={() => (name.trim() ? save.mutate({ name: name.trim(), perms }) : setError("Mohon isi nama peran."))}>
            Simpan Peran
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RoleManager() {
  const qc = useQueryClient();
  const roles = useQuery({ queryKey: ["roles"], queryFn: () => apiGet<RoleOut[]>("/roles") });
  const [dialog, setDialog] = useState<{ role: RoleOut | null } | null>(null);
  const [deleting, setDeleting] = useState<RoleOut | null>(null);
  const remove = useMutation({
    mutationFn: (r: RoleOut) => apiDelete(`/roles/${r.id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["roles"] }); setDeleting(null); toast.success("Peran berhasil dihapus."); },
    onError: (e) => { setDeleting(null); toast.error(errorMessage(e)); },
  });
  return (
    <Panel>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold">Peran & Hak Akses</h2>
          <p className="text-base text-[#40594B]">Atur menu apa saja yang bisa dibuka setiap peran.</p>
        </div>
        <Button className={btnPrimary} onClick={() => setDialog({ role: null })} data-testid="role-add-button"><Plus className="size-5" /> Tambah Peran</Button>
      </div>
      <div className="flex flex-col gap-2" data-testid="role-list">
        {(roles.data ?? []).map((r) => {
          const granted = MODULE_INFO.filter((m) => (r.perms[m.key] ?? 0) > 0);
          return (
            <div key={r.id} className="flex flex-col gap-3 rounded-xl border border-[#E3EBE6] p-4 sm:flex-row sm:items-center" data-testid={`role-row-${r.id}`}>
              <div className="flex-1">
                <p className="flex items-center gap-2 text-base font-bold">{r.is_ketua && <ShieldCheck className="size-5 text-[#2E7D5B]" />}{r.name}</p>
                <p className="text-sm text-[#4A6154]">{r.user_count} akun memakai peran ini</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {r.is_ketua ? <span className="rounded-full bg-[#E8F5E9] px-3 py-0.5 text-sm font-semibold text-[#1B5E3C]">Akses penuh</span>
                    : granted.length === 0 ? <span className="text-sm text-[#5C7366]">Belum ada akses</span>
                    : granted.map((m) => (
                      <span key={m.key} className="rounded-full bg-[#E8F5E9] px-3 py-0.5 text-sm font-semibold text-[#1B5E3C]">
                        {m.label.split(" (")[0]}: {levelLabel(m, r.perms[m.key] ?? 0)}
                      </span>
                    ))}
                </div>
              </div>
              <div className="flex gap-2">
                <Button className={`${btnSecondary} h-11 px-4`} onClick={() => setDialog({ role: r })} data-testid={`role-edit-${r.id}`}><Pencil className="size-4" /> Ubah</Button>
                {!r.is_ketua && r.user_count === 0 && (
                  <Button className="h-11 rounded-xl border border-[#F3B4B4] bg-white px-4 text-base font-semibold text-[#B91C1C] hover:bg-[#FEE2E2]" onClick={() => setDeleting(r)} data-testid={`role-delete-${r.id}`}>
                    <Trash2 className="size-4" /> Hapus
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {dialog && <RoleDialog role={dialog.role} onClose={() => setDialog(null)} />}
      <ConfirmDialog open={deleting !== null} onOpenChange={(o) => !o && setDeleting(null)} title="Hapus peran ini?"
        description={`Peran "${deleting?.name ?? ""}" akan dihapus.`} onConfirm={() => deleting && remove.mutate(deleting)} pending={remove.isPending} />
    </Panel>
  );
}

const SECTIONS = [
  { key: "kategori", label: "Kategori Barang", ketua: false },
  { key: "keterangan", label: "Keterangan Barang Keluar", ketua: false },
  { key: "satuan", label: "Satuan Barang", ketua: false },
  { key: "peran", label: "Peran & Akses", ketua: true },
  { key: "pengguna", label: "Pengguna", ketua: true },
] as const;

export default function Pengaturan() {
  const user = useUser();
  const sections = SECTIONS.filter((s) => (s.ketua ? user.is_ketua : can(user, "barang", 3)));
  const [picked, setPicked] = useState<(typeof SECTIONS)[number]["key"] | null>(null);
  const section = picked && sections.some((s) => s.key === picked) ? picked : sections[0]?.key;
  return (
    <Restricted allowed={sections.length > 0}>
      <PageHeader title="Pengaturan" subtitle="Atur pilihan formulir, peran, dan akun pengguna." />
      <div className="mb-5 grid grid-cols-2 gap-2 xl:grid-cols-5" data-testid="settings-tabs">
        {sections.map((s) => (
          <button
            key={s.key}
            onClick={() => setPicked(s.key)}
            data-testid={`settings-tab-${s.key}`}
            className={cn(
              "min-h-14 rounded-xl border-2 px-3 text-base font-bold transition-colors duration-150",
              section === s.key ? "border-[#2E7D5B] bg-[#2E7D5B] text-white" : "border-[#D8E2DC] bg-white text-[#14261C] hover:border-[#2E7D5B]",
            )}
          >
            {s.label}
          </button>
        ))}
      </div>
      {section === "kategori" && <OptionManager kind="categories" label="Kategori" help="Kategori aktif muncul di formulir Barang Masuk." />}
      {section === "keterangan" && <OptionManager kind="reasons" label="Keterangan" help="Keterangan aktif muncul sebagai pilihan di formulir Barang Keluar." />}
      {section === "satuan" && <OptionManager kind="units" label="Satuan" help="Satuan aktif muncul di formulir Barang Masuk." />}
      {section === "peran" && <RoleManager />}
      {section === "pengguna" && <UserManager />}
    </Restricted>
  );
}
