import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Armchair, ArrowDownToLine, ArrowUpFromLine, HandCoins, HeartPulse, IdCard, Package, Plus, Users } from "lucide-react";
import { apiGet } from "@/lib/api";
import { formatQty, formatRupiah } from "@/lib/format";
import { can, useUser } from "@/lib/queries";
import type { Dashboard, User } from "@/lib/types";
import { EmptyState, Panel, StatusBadge } from "@/components/common";
import { DonationRow, IncomingRow, OutgoingRow } from "@/components/RecordRows";

const ACTIONS: { to: string; label: string; testid: string; ok: (u: User) => boolean }[] = [
  { to: "/barang-masuk", label: "Tambah Barang Masuk", testid: "quick-add-incoming-button", ok: (u) => can(u, "barang", 2) },
  { to: "/barang-keluar", label: "Tambah Barang Keluar", testid: "quick-add-outgoing-button", ok: (u) => can(u, "barang", 2) },
  { to: "/sumbangan", label: "Catat Sumbangan", testid: "quick-add-donation-button", ok: (u) => can(u, "sumbangan", 2) },
  { to: "/data-oma?tambah=1", label: "Tambah Data Oma", testid: "quick-add-oma-button", ok: (u) => can(u, "oma", 2) },
  { to: "/inventaris?tambah=1", label: "Tambah Inventaris", testid: "quick-add-inventory-button", ok: (u) => can(u, "inventaris", 2) },
  { to: "/data-karyawan?tambah=1", label: "Tambah Data Karyawan", testid: "quick-add-karyawan-button", ok: (u) => can(u, "karyawan", 2) },
];

function Section({ title, link, children, testid }: { title: string; link: string; children: React.ReactNode; testid: string }) {
  return (
    <Panel data-testid={testid}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold">{title}</h2>
        <Link to={link} className="text-base font-semibold text-[#1B5E3C] underline-offset-4 hover:underline">
          Lihat semua
        </Link>
      </div>
      <div className="flex flex-col gap-3">{children}</div>
    </Panel>
  );
}

export default function Beranda() {
  const user = useUser();
  const { data, isError } = useQuery({ queryKey: ["dashboard"], queryFn: () => apiGet<Dashboard>("/dashboard") });
  const d = isError ? undefined : data;

  const allCards = [
    { label: "Jenis Barang Tersedia", value: d ? `${d.item_types}` : "–", icon: Package, cls: "bg-[#E8F5E9] text-[#1B5E3C]", testid: "stat-item-types" },
    { label: "Barang Masuk Bulan Ini", value: d ? `${d.incoming_month}` : "–", icon: ArrowDownToLine, cls: "bg-[#E8F5E9] text-[#1B5E3C]", testid: "stat-incoming-month" },
    { label: "Barang Keluar Bulan Ini", value: d ? `${d.outgoing_month}` : "–", icon: ArrowUpFromLine, cls: "bg-[#FEF3C7] text-[#92400E]", testid: "stat-outgoing-month" },
    { label: "Total Sumbangan Bulan Ini", value: d ? formatRupiah(d.donation_month) : "–", icon: HandCoins, cls: "bg-[#E0F2FE] text-[#075985]", testid: "stat-donation-month" },
    { label: "Data Oma Tercatat", value: d ? `${d.oma_count}` : "–", icon: HeartPulse, cls: "bg-[#FCE7F3] text-[#9D174D]", testid: "stat-oma" },
    { label: "Data Pengurus", value: d ? `${d.pengurus_count}` : "–", icon: Users, cls: "bg-[#E8F5E9] text-[#1B5E3C]", testid: "stat-pengurus" },
    { label: "Data Karyawan", value: d ? `${d.karyawan_count}` : "–", icon: IdCard, cls: "bg-[#E8F5E9] text-[#1B5E3C]", testid: "stat-karyawan" },
    { label: `Barang Inventaris (${d ? d.room_count : "–"} ruangan)`, value: d ? `${d.inventory_count}` : "–", icon: Armchair, cls: "bg-[#FEF3C7] text-[#92400E]", testid: "stat-inventory" },
  ];
  const cardOk: Record<string, boolean> = {
    "stat-item-types": can(user, "barang"), "stat-incoming-month": can(user, "barang"), "stat-outgoing-month": can(user, "barang"),
    "stat-donation-month": can(user, "sumbangan"), "stat-oma": can(user, "oma"), "stat-pengurus": can(user, "pengurus"),
    "stat-karyawan": can(user, "karyawan"), "stat-inventory": can(user, "inventaris"),
  };
  const cards = allCards.filter((c) => cardOk[c.testid]);
  const actions = ACTIONS.filter((a) => a.ok(user));
  const noAccess = cards.length === 0 && actions.length === 0;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[26px] leading-tight font-bold sm:text-[34px]" data-testid="page-title">
          Selamat Datang di Karya Kasih Jakarta
        </h1>
        <p className="mt-1 text-lg text-[#40594B]">Sistem Informasi Barang dan Sumbangan.</p>
        <p className="mt-1 text-base text-[#4A6154]">Halo, {user.full_name}. Apa yang ingin Anda catat hari ini?</p>
      </div>

      {noAccess && (
        <Panel data-testid="dashboard-no-access">
          <p className="text-lg font-bold">Akun Anda belum memiliki akses menu.</p>
          <p className="text-base text-[#40594B]">Silakan hubungi Ketua untuk mengatur peran akun Anda.</p>
        </Panel>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        {actions.map((a) => (
          <Link
            key={a.to}
            to={a.to}
            data-testid={a.testid}
            className="flex min-h-[72px] items-center gap-3 rounded-2xl bg-[#2E7D5B] px-5 py-4 text-lg font-bold text-white shadow-sm transition-colors duration-150 hover:bg-[#24664A] focus-visible:ring-3 focus-visible:ring-[#2E7D5B]/40"
          >
            <span className="flex size-11 items-center justify-center rounded-xl bg-white/15">
              <Plus className="size-6" />
            </span>
            {a.label}
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="flex items-center gap-4 rounded-2xl border border-[#D8E2DC] bg-white p-5" data-testid={c.testid}>
            <div className={`flex size-14 shrink-0 items-center justify-center rounded-2xl ${c.cls}`}>
              <c.icon className="size-7" />
            </div>
            <div className="min-w-0">
              <p className="text-[26px] leading-tight font-extrabold break-words" data-testid={`${c.testid}-value`}>{c.value}</p>
              <p className="text-base text-[#40594B]">{c.label}</p>
            </div>
          </div>
        ))}
      </div>

      {d && d.low_stock.length > 0 && (
        <Panel className="border-[#F5D58A] bg-[#FFFBEB]" data-testid="low-stock-panel">
          <div className="mb-3 flex items-center gap-2 text-[#92400E]">
            <AlertTriangle className="size-6" />
            <h2 className="text-xl font-bold">Stok Hampir Habis</h2>
          </div>
          <div className="flex flex-col gap-2">
            {d.low_stock.map((i) => (
              <div key={i.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-4 py-3" data-testid={`low-stock-item-${i.id}`}>
                <span className="text-base font-semibold">{i.name}</span>
                <span className="flex items-center gap-3">
                  <span className="text-base font-bold">{formatQty(i.stock)} {i.unit_name}</span>
                  <StatusBadge status={i.status} />
                </span>
              </div>
            ))}
          </div>
        </Panel>
      )}

      {can(user, "barang") && <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Barang Masuk Terbaru" link="/riwayat?tab=masuk" testid="recent-incoming">
          {d?.recent_incoming.length ? d.recent_incoming.map((r) => <IncomingRow key={r.id} r={r} />) : <EmptyState text="Belum ada barang masuk." />}
        </Section>
        <Section title="Barang Keluar Terbaru" link="/riwayat?tab=keluar" testid="recent-outgoing">
          {d?.recent_outgoing.length ? d.recent_outgoing.map((r) => <OutgoingRow key={r.id} r={r} />) : <EmptyState text="Belum ada barang keluar." />}
        </Section>
      </div>}
      {can(user, "sumbangan") && <Section title="Sumbangan Terbaru" link="/sumbangan" testid="recent-donations">
        {d?.recent_donations.length ? d.recent_donations.map((r) => <DonationRow key={r.id} r={r} />) : <EmptyState text="Belum ada sumbangan." />}
      </Section>}
    </div>
  );
}
