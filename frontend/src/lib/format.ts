import { ApiError } from "@/lib/api";

const BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

export function formatDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-");
  if (!y || !m || !d) return iso;
  return `${d} ${BULAN[Number(m) - 1] ?? m} ${y}`;
}

export function formatDateTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString("id-ID", {
    day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta",
  }) + " WIB";
}

export const formatRupiah = (n: number) => "Rp" + Math.round(n).toLocaleString("id-ID");

export const formatQty = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 2 });

/** "1,5" or "1.5" -> 1.5 ; empty/invalid -> NaN */
export const parseQty = (s: string) => (s.trim() === "" ? NaN : Number(s.replace(",", ".")));

/** Keep only digits for Rupiah input. */
export const digitsOnly = (s: string) => s.replace(/\D/g, "");

export const formatThousands = (digits: string) =>
  digits === "" ? "" : Number(digits).toLocaleString("id-ID");

export function errorMessage(err: unknown, fallback = "Maaf, terjadi kesalahan. Silakan coba lagi."): string {
  if (err instanceof ApiError) {
    const body = err.body as { detail?: unknown } | null;
    if (body && typeof body.detail === "string") return body.detail;
    if (err.status === 422) return "Data belum lengkap atau tidak sesuai. Mohon periksa kembali.";
    if (err.status >= 500) return "Maaf, server sedang bermasalah. Silakan coba lagi sebentar lagi.";
  }
  if (err instanceof TypeError) return "Tidak dapat terhubung ke server. Periksa koneksi internet Anda.";
  return fallback;
}

export function buildQuery(params: Record<string, string | undefined>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v) sp.set(k, v);
  });
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export const firstOfMonth = (iso: string) => `${iso.slice(0, 7)}-01`;
