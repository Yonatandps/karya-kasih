import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Lock, Pencil, Plus, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog, Field, NativeSelect, PageHeader, Panel, btnPrimary, btnSecondary, inputCls } from "@/components/common";
import { apiDelete, apiGet, apiPost, apiPut } from "@/lib/api";
import { errorMessage, formatDateTime } from "@/lib/format";
import { useOptions, useUser } from "@/lib/queries";
import { cn } from "@/lib/utils";
import type { OptionItem, OptionKind, Role, User, UserAdmin, UserCreate, UserUpdate } from "@/lib/types";

export function AdminOnly({ children }: { children: ReactNode }) {
  const user = useUser();
  if (user.role !== "admin") {
    return (
      <Panel className="flex flex-col items-center gap-3 py-10 text-center" data-testid="admin-only-message">
        <Lock className="size-10 text-[#5C7366]" />
        <p className="text-xl font-bold">Halaman ini khusus Admin</p>
        <p className="text-base text-[#40594B]">Silakan hubungi Admin panti jika Anda memerlukan akses.</p>
      </Panel>
    );
  }
  return <>{children}</>;
}

const ROLE_LABEL: Record<Role, string> = { admin: "Admin", petugas: "Petugas" };
const errBox = "rounded-xl bg-[#FEE2E2] px-4 py-3 text-base text-[#991B1B]";

function OptionManager({ kind, label, help }: { kind: OptionKind; label: string; help: string }) {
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
  const [role, setRole] = useState<Role>(user?.role ?? "petugas");
  const [active, setActive] = useState(user?.active ?? true);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const save = useMutation({
    mutationFn: () =>
      user
        ? apiPut<User>(`/users/${user.id}`, { full_name: fullName.trim(), role, active, password: password || null } satisfies UserUpdate)
        : apiPost<User>("/users", { username: username.trim(), full_name: fullName.trim(), password, role } satisfies UserCreate),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["users"] }); toast.success(user ? "Akun berhasil diperbarui." : "Akun baru berhasil dibuat."); onClose(); },
    onError: (e) => setError(errorMessage(e)),
  });

  const submit = () => {
    setError("");
    if (!user && username.trim().length < 3) return setError("Nama pengguna minimal 3 huruf.");
    if (!fullName.trim()) return setError("Mohon isi nama lengkap.");
    if (!user && password.length < 4) return setError("Kata sandi minimal 4 karakter.");
    if (user && password && password.length < 4) return setError("Kata sandi minimal 4 karakter.");
    save.mutate();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg" data-testid="user-dialog">
        <DialogHeader><DialogTitle className="text-xl">{user ? "Ubah Akun" : "Tambah Akun Petugas"}</DialogTitle></DialogHeader>
        <div className="flex flex-col gap-4">
          <Field label="Nama Pengguna" hint={user ? "(tidak bisa diubah)" : "(untuk masuk, tanpa spasi)"}>
            <Input className={inputCls} value={username} disabled={!!user} autoCapitalize="none" onChange={(e) => setUsername(e.target.value)} data-testid="user-username-input" />
          </Field>
          <Field label="Nama Lengkap"><Input className={inputCls} value={fullName} onChange={(e) => setFullName(e.target.value)} data-testid="user-fullname-input" /></Field>
          <Field label={user ? "Kata Sandi Baru" : "Kata Sandi"} hint={user ? "(kosongkan jika tidak diganti)" : undefined}>
            <Input className={inputCls} type="text" value={password} onChange={(e) => setPassword(e.target.value)} data-testid="user-password-input" />
          </Field>
          <Field label="Hak Akses">
            <NativeSelect testid="user-role-select" value={role} onChange={(v) => setRole(v as Role)} options={[{ value: "petugas", label: "Petugas" }, { value: "admin", label: "Admin" }]} />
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
          <p className="text-base text-[#40594B]">Tambah dan kelola akun Admin dan Petugas.</p>
        </div>
        <Button className={btnPrimary} onClick={() => setDialog({ user: null })} data-testid="user-add-button">
          <UserPlus className="size-5" /> Tambah Akun Petugas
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
              <span className="rounded-full bg-[#E8F5E9] px-3 py-1 text-sm font-semibold text-[#1B5E3C]">{ROLE_LABEL[u.role]}</span>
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

const SECTIONS = [
  { key: "kategori", label: "Kategori Barang" },
  { key: "keterangan", label: "Keterangan Barang Keluar" },
  { key: "satuan", label: "Satuan Barang" },
  { key: "pengguna", label: "Pengguna" },
] as const;

export default function Pengaturan() {
  const [section, setSection] = useState<(typeof SECTIONS)[number]["key"]>("kategori");
  return (
    <AdminOnly>
      <PageHeader title="Pengaturan" subtitle="Atur pilihan yang muncul di formulir dan kelola akun pengguna." />
      <div className="mb-5 grid grid-cols-2 gap-2 xl:grid-cols-4" data-testid="settings-tabs">
        {SECTIONS.map((s) => (
          <button
            key={s.key}
            onClick={() => setSection(s.key)}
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
      {section === "pengguna" && <UserManager />}
    </AdminOnly>
  );
}
