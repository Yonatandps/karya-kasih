import { useState } from "react";
import { Link, NavLink, Navigate, Outlet } from "react-router-dom";
import {
  ArrowDownToLine, ArrowUpFromLine, FileSpreadsheet, HandCoins, History, Home, LogOut, Menu, Package, Settings, UserCircle,
} from "lucide-react";
import { ApiError } from "@/lib/api";
import { endSession } from "@/lib/session";
import { useMe, type LayoutContext } from "@/lib/queries";
import { Logo } from "@/components/common";
import { cn } from "@/lib/utils";

export const NAV = [
  { to: "/", label: "Beranda", icon: Home, testid: "nav-beranda" },
  { to: "/barang-masuk", label: "Barang Masuk", icon: ArrowDownToLine, testid: "nav-barang-masuk" },
  { to: "/barang-keluar", label: "Barang Keluar", icon: ArrowUpFromLine, testid: "nav-barang-keluar" },
  { to: "/stok", label: "Stok Barang", icon: Package, testid: "nav-stok" },
  { to: "/sumbangan", label: "Sumbangan", icon: HandCoins, testid: "nav-sumbangan" },
  { to: "/riwayat", label: "Riwayat", icon: History, testid: "nav-riwayat" },
  { to: "/akun", label: "Akun Saya", icon: UserCircle, testid: "nav-akun" },
  { to: "/laporan", label: "Laporan", icon: FileSpreadsheet, testid: "nav-laporan", admin: true },
  { to: "/pengaturan", label: "Pengaturan", icon: Settings, testid: "nav-pengaturan", admin: true },
];

const MOBILE_NAV = [
  { to: "/", label: "Beranda", icon: Home, testid: "mnav-beranda" },
  { to: "/barang-masuk", label: "Masuk", icon: ArrowDownToLine, testid: "mnav-barang-masuk" },
  { to: "/barang-keluar", label: "Keluar", icon: ArrowUpFromLine, testid: "mnav-barang-keluar" },
  { to: "/stok", label: "Stok", icon: Package, testid: "mnav-stok" },
  { to: "/menu", label: "Lainnya", icon: Menu, testid: "mnav-lainnya" },
];

export default function AppLayout() {
  const me = useMe();
  const [loggingOut, setLoggingOut] = useState(false);

  if (me.isError && me.error instanceof ApiError && me.error.status === 401) {
    return <Navigate to="/login" replace />;
  }
  const user = me.data;
  const isAdmin = user?.role === "admin";

  const logout = async () => {
    setLoggingOut(true);
    await endSession();
  };

  return (
    <div className="min-h-svh bg-[#F4F7F5] text-[#14261C]">
      {/* Sidebar (desktop) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 flex-col bg-[#1B3B2B] text-white lg:flex print:hidden">
        <Link to="/" className="flex items-center gap-3 px-6 py-6" data-testid="sidebar-brand">
          <Logo />
          <div className="leading-tight">
            <p className="text-sm font-semibold tracking-wide text-[#C2D6CB]">LOGISTIK</p>
            <p className="text-lg font-bold">Karya Kasih Jakarta</p>
          </div>
        </Link>
        <nav className="flex flex-1 flex-col gap-1 px-4" data-testid="sidebar-nav">
          {NAV.filter((n) => !n.admin || isAdmin).map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === "/"}
              data-testid={n.testid}
              className={({ isActive }) =>
                cn(
                  "flex min-h-12 items-center gap-3 rounded-xl px-4 text-base font-semibold transition-colors duration-150",
                  isActive ? "bg-[#2E7D5B] text-white" : "text-[#DCE8E1] hover:bg-[#244D38]",
                )
              }
            >
              <n.icon className="size-5" />
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-white/10 p-4">
          {user && (
            <Link to="/akun" className="mb-3 block rounded-xl px-2 py-1 transition-colors duration-150 hover:bg-[#244D38]" data-testid="sidebar-user">
              <p className="text-base font-semibold">{user.full_name}</p>
              <p className="text-sm text-[#C2D6CB]">{isAdmin ? "Admin" : "Petugas"} · Lihat akun</p>
            </Link>
          )}
          <button
            onClick={logout}
            disabled={loggingOut}
            data-testid="logout-button"
            className="flex min-h-12 w-full items-center gap-3 rounded-xl px-4 text-base font-semibold text-[#DCE8E1] transition-colors duration-150 hover:bg-[#244D38]"
          >
            <LogOut className="size-5" /> Keluar dari Akun
          </button>
        </div>
      </aside>

      {/* Mobile header */}
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-[#D8E2DC] bg-white px-4 py-3 lg:hidden print:hidden">
        <Logo />
        <div className="flex-1 leading-tight">
          <p className="text-base font-bold">Karya Kasih Jakarta</p>
          {user && <p className="text-sm text-[#4A6154]">{user.full_name}</p>}
        </div>
      </header>

      <main className="px-4 pt-6 pb-32 sm:px-6 lg:ml-72 lg:px-10 lg:pt-10 lg:pb-12 print:m-0 print:p-0">
        <div className="mx-auto max-w-6xl">
          {user ? (
            <Outlet context={{ user } satisfies LayoutContext} />
          ) : me.isError ? (
            <div className="rounded-2xl border border-[#D8E2DC] bg-white p-6 text-base text-[#40594B]" data-testid="connection-error">
              Tidak dapat terhubung ke server. Periksa koneksi internet Anda, lalu muat ulang halaman.
            </div>
          ) : (
            <div className="h-40 animate-pulse rounded-2xl bg-white" data-testid="page-loading" />
          )}
        </div>
      </main>

      {/* Bottom nav (mobile) */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[#D8E2DC] bg-white pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden" data-testid="bottom-nav">
        {MOBILE_NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.to === "/"}
            data-testid={n.testid}
            className={({ isActive }) =>
              cn(
                "flex min-h-[68px] flex-col items-center justify-center gap-1 text-sm font-semibold transition-colors duration-150",
                isActive ? "text-[#1B5E3C]" : "text-[#5C7366]",
              )
            }
          >
            {({ isActive }) => (
              <>
                <span className={cn("rounded-full px-4 py-1", isActive && "bg-[#E8F5E9]")}>
                  <n.icon className="size-6" />
                </span>
                {n.label}
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
