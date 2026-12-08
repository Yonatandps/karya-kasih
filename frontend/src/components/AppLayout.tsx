import { useState } from "react";
import { Link, NavLink, Navigate, Outlet } from "react-router-dom";
import {
  Armchair, ArrowDownToLine, ArrowUpFromLine, FileSpreadsheet, HandCoins, HeartPulse, History, Home, IdCard, LogOut, Menu,
  Package, Settings, UserCircle, Users, type LucideIcon,
} from "lucide-react";
import { ApiError } from "@/lib/api";
import { endSession } from "@/lib/session";
import { can, useMe, type LayoutContext } from "@/lib/queries";
import type { User } from "@/lib/types";
import { Logo } from "@/components/common";
import { cn } from "@/lib/utils";

export interface NavItem {
  to: string;
  label: string;
  short: string;
  icon: LucideIcon;
  testid: string;
  show: (u: User) => boolean;
}

export const NAV: NavItem[] = [
  { to: "/", label: "Beranda", short: "Beranda", icon: Home, testid: "nav-beranda", show: () => true },
  { to: "/barang-masuk", label: "Barang Masuk", short: "Masuk", icon: ArrowDownToLine, testid: "nav-barang-masuk", show: (u) => can(u, "barang", 2) },
  { to: "/barang-keluar", label: "Barang Keluar", short: "Keluar", icon: ArrowUpFromLine, testid: "nav-barang-keluar", show: (u) => can(u, "barang", 2) },
  { to: "/stok", label: "Stok Barang", short: "Stok", icon: Package, testid: "nav-stok", show: (u) => can(u, "barang") },
  { to: "/inventaris", label: "Inventaris Panti", short: "Inventaris", icon: Armchair, testid: "nav-inventaris", show: (u) => can(u, "inventaris") },
  { to: "/sumbangan", label: "Sumbangan", short: "Sumbangan", icon: HandCoins, testid: "nav-sumbangan", show: (u) => can(u, "sumbangan") },
  { to: "/data-oma", label: "Data Oma", short: "Oma", icon: HeartPulse, testid: "nav-data-oma", show: (u) => can(u, "oma") },
  { to: "/data-pengurus", label: "Data Pengurus", short: "Pengurus", icon: Users, testid: "nav-data-pengurus", show: (u) => can(u, "pengurus") },
  { to: "/data-karyawan", label: "Data Karyawan", short: "Karyawan", icon: IdCard, testid: "nav-data-karyawan", show: (u) => can(u, "karyawan") },
  { to: "/riwayat", label: "Riwayat", short: "Riwayat", icon: History, testid: "nav-riwayat", show: (u) => can(u, "barang") || can(u, "sumbangan") },
  { to: "/laporan", label: "Laporan", short: "Laporan", icon: FileSpreadsheet, testid: "nav-laporan", show: (u) => can(u, "laporan") && (["barang", "sumbangan", "oma", "inventaris"] as const).some((m) => can(u, m)) },
  { to: "/akun", label: "Akun Saya", short: "Akun", icon: UserCircle, testid: "nav-akun", show: () => true },
  { to: "/pengaturan", label: "Pengaturan", short: "Pengaturan", icon: Settings, testid: "nav-pengaturan", show: (u) => u.is_ketua || can(u, "barang", 3) },
];

export default function AppLayout() {
  const me = useMe();
  const [loggingOut, setLoggingOut] = useState(false);

  if (me.isError && me.error instanceof ApiError && me.error.status === 401) {
    return <Navigate to="/login" replace />;
  }
  const user = me.data;
  const nav = user ? NAV.filter((n) => n.show(user)) : [];
  const mobileNav = [
    ...nav.filter((n) => n.to !== "/akun" && n.to !== "/pengaturan").slice(0, 4),
    { to: "/menu", short: "Lainnya", icon: Menu, testid: "mnav-lainnya" },
  ];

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
        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-4 pb-2" data-testid="sidebar-nav">
          {nav.map((n) => (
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
              <p className="text-sm text-[#C2D6CB]">{user.role_name} · Lihat akun</p>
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
      <nav style={{ gridTemplateColumns: `repeat(${mobileNav.length}, minmax(0, 1fr))` }} className="fixed inset-x-0 bottom-0 z-30 grid border-t border-[#D8E2DC] bg-white pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden" data-testid="bottom-nav">
        {mobileNav.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.to === "/"}
            data-testid={n.to === "/menu" ? n.testid : `m${n.testid}`}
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
                {n.short}
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
