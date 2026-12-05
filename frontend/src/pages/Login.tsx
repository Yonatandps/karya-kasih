import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, Logo, btnPrimary, inputCls } from "@/components/common";
import { apiPost } from "@/lib/api";
import { beginSession } from "@/lib/session";
import { errorMessage } from "@/lib/format";
import type { User } from "@/lib/types";

export default function Login() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");

  const login = useMutation({
    mutationFn: () => apiPost<User>("/auth/login", { username, password }),
    onSuccess: () => {
      beginSession();
      navigate("/", { replace: true });
    },
    onError: (e) => setError(errorMessage(e)),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!username.trim() || !password) {
      setError("Mohon isi nama pengguna dan kata sandi.");
      return;
    }
    login.mutate();
  };

  return (
    <div className="flex min-h-svh items-center justify-center bg-[#F4F7F5] px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 flex flex-col items-center text-center">
          <Logo size="lg" />
          <h1 className="mt-5 text-[28px] font-extrabold tracking-wide text-[#1B3B2B] sm:text-[32px]" data-testid="login-title">
            KARYA KASIH JAKARTA
          </h1>
          <p className="mt-2 text-lg text-[#40594B]">Sistem Informasi Barang dan Sumbangan</p>
        </div>
        <form onSubmit={submit} className="flex flex-col gap-5 rounded-2xl border border-[#D8E2DC] bg-white p-6 shadow-sm sm:p-8" data-testid="login-form">
          <Field label="Nama Pengguna" htmlFor="username">
            <Input
              id="username"
              autoComplete="username"
              autoCapitalize="none"
              className={inputCls}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Contoh: admin"
              data-testid="login-username-input"
            />
          </Field>
          <Field label="Kata Sandi" htmlFor="password">
            <div className="relative">
              <Input
                id="password"
                type={show ? "text" : "password"}
                autoComplete="current-password"
                className={`${inputCls} pr-14`}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan kata sandi"
                data-testid="login-password-input"
              />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                className="absolute top-1/2 right-2 flex size-10 -translate-y-1/2 items-center justify-center rounded-lg text-[#40594B] hover:bg-[#EAF2EC]"
                aria-label={show ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                data-testid="login-toggle-password-button"
              >
                {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
              </button>
            </div>
          </Field>
          {error && (
            <p className="rounded-xl bg-[#FEE2E2] px-4 py-3 text-base font-medium text-[#991B1B]" role="alert" data-testid="login-error">
              {error}
            </p>
          )}
          <Button type="submit" className={`${btnPrimary} h-14 text-lg`} disabled={login.isPending} data-testid="login-submit-button">
            {login.isPending ? "Sedang masuk..." : "Masuk"}
          </Button>
        </form>
        <p className="mt-6 text-center text-sm text-[#4A6154]">Lupa kata sandi? Silakan hubungi Admin panti.</p>
      </div>
    </div>
  );
}
