import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Eye, EyeOff, KeyRound, UserCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, PageHeader, Panel, btnPrimary, inputCls } from "@/components/common";
import { apiPost, apiPut } from "@/lib/api";
import { errorMessage } from "@/lib/format";
import { useUser } from "@/lib/queries";
import type { MeUpdate, PasswordChange, User } from "@/lib/types";

const errBox = "rounded-xl bg-[#FEE2E2] px-4 py-3 text-base font-medium text-[#991B1B]";

function PasswordInput({ value, onChange, testid, id }: { value: string; onChange: (v: string) => void; testid: string; id: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input id={id} type={show ? "text" : "password"} className={`${inputCls} pr-14`} value={value} onChange={(e) => onChange(e.target.value)} data-testid={testid} />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute top-1/2 right-2 flex size-10 -translate-y-1/2 items-center justify-center rounded-lg text-[#40594B] hover:bg-[#EAF2EC]"
        aria-label={show ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
        data-testid={`${testid}-toggle`}
      >
        {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
      </button>
    </div>
  );
}

export default function AkunSaya() {
  const user = useUser();
  const qc = useQueryClient();
  const [fullName, setFullName] = useState(user.full_name);
  const [username, setUsername] = useState(user.username);
  const [nameError, setNameError] = useState("");
  const [oldPw, setOldPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwError, setPwError] = useState("");

  const saveName = useMutation({
    mutationFn: (body: MeUpdate) => apiPut<User>("/auth/me", body),
    onSuccess: (u) => { qc.setQueryData(["me"], u); setNameError(""); toast.success("Data akun berhasil diperbarui.", { description: `Nama pengguna untuk masuk: ${u.username}` }); },
    onError: (e) => setNameError(errorMessage(e)),
  });
  const changePw = useMutation({
    mutationFn: (body: PasswordChange) => apiPost("/auth/change-password", body),
    onSuccess: () => {
      setOldPw(""); setNewPw(""); setConfirmPw(""); setPwError("");
      toast.success("Kata sandi berhasil diganti.", { description: "Gunakan kata sandi baru saat masuk berikutnya." });
    },
    onError: (e) => setPwError(errorMessage(e)),
  });

  const submitName = (e: FormEvent) => {
    e.preventDefault();
    setNameError("");
    if (!fullName.trim()) return setNameError("Nama lengkap tidak boleh kosong.");
    if (username.trim().length < 3) return setNameError("Nama pengguna minimal 3 huruf.");
    if (/\s/.test(username.trim())) return setNameError("Nama pengguna tidak boleh memakai spasi.");
    saveName.mutate({ full_name: fullName.trim(), username: username.trim() });
  };
  const submitPw = (e: FormEvent) => {
    e.preventDefault();
    setPwError("");
    if (!oldPw) return setPwError("Mohon isi kata sandi lama.");
    if (newPw.length < 4) return setPwError("Kata sandi baru minimal 4 karakter.");
    if (newPw !== confirmPw) return setPwError("Kata sandi baru dan ulangi kata sandi tidak sama.");
    changePw.mutate({ old_password: oldPw, new_password: newPw });
  };

  return (
    <div>
      <PageHeader title="Akun Saya" subtitle="Ubah nama, nama pengguna, dan kata sandi akun Anda." />
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel>
          <div className="mb-5 flex items-center gap-4">
            <span className="flex size-14 items-center justify-center rounded-2xl bg-[#E8F5E9] text-[#1B5E3C]"><UserCircle className="size-8" /></span>
            <div>
              <p className="text-xl font-bold" data-testid="account-fullname">{user.full_name}</p>
              <p className="text-base text-[#40594B]" data-testid="account-username">
                Nama pengguna: {user.username} · {user.role === "admin" ? "Admin" : "Petugas"}
              </p>
            </div>
          </div>
          <form onSubmit={submitName} className="flex flex-col gap-5" data-testid="account-name-form">
            <Field label="Nama Lengkap" htmlFor="fullname">
              <Input id="fullname" className={inputCls} value={fullName} onChange={(e) => setFullName(e.target.value)} data-testid="account-fullname-input" />
            </Field>
            <Field label="Nama Pengguna" hint="(dipakai untuk masuk, tanpa spasi)" htmlFor="username">
              <Input id="username" autoCapitalize="none" className={inputCls} value={username} onChange={(e) => setUsername(e.target.value)} data-testid="account-username-input" />
            </Field>
            <p className="text-sm text-[#4A6154]">Jika nama pengguna diganti, gunakan nama pengguna baru saat masuk berikutnya.</p>
            {nameError && <p className={errBox} role="alert" data-testid="account-name-error">{nameError}</p>}
            <Button type="submit" className={btnPrimary} disabled={saveName.isPending} data-testid="account-name-save-button">
              {saveName.isPending ? "Menyimpan..." : "Simpan Perubahan"}
            </Button>
          </form>
        </Panel>

        <Panel>
          <div className="mb-5 flex items-center gap-4">
            <span className="flex size-14 items-center justify-center rounded-2xl bg-[#FEF3C7] text-[#92400E]"><KeyRound className="size-7" /></span>
            <div>
              <h2 className="text-xl font-bold">Ganti Kata Sandi</h2>
              <p className="text-base text-[#40594B]">Isi kata sandi lama, lalu kata sandi baru dua kali.</p>
            </div>
          </div>
          <form onSubmit={submitPw} className="flex flex-col gap-5" data-testid="account-password-form">
            <Field label="Kata Sandi Lama" htmlFor="oldpw"><PasswordInput id="oldpw" value={oldPw} onChange={setOldPw} testid="account-old-password-input" /></Field>
            <Field label="Kata Sandi Baru" hint="(minimal 4 karakter)" htmlFor="newpw"><PasswordInput id="newpw" value={newPw} onChange={setNewPw} testid="account-new-password-input" /></Field>
            <Field label="Ulangi Kata Sandi Baru" htmlFor="confirmpw"><PasswordInput id="confirmpw" value={confirmPw} onChange={setConfirmPw} testid="account-confirm-password-input" /></Field>
            {pwError && <p className={errBox} role="alert" data-testid="account-password-error">{pwError}</p>}
            <Button type="submit" className={btnPrimary} disabled={changePw.isPending} data-testid="account-password-save-button">
              {changePw.isPending ? "Menyimpan..." : "Ganti Kata Sandi"}
            </Button>
          </form>
        </Panel>
      </div>
    </div>
  );
}
