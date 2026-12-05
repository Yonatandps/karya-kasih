import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, HandCoins, Package, Plus } from "lucide-react";
import { apiGet } from "@/lib/api";
import { formatQty, formatRupiah } from "@/lib/format";
import { useUser } from "@/lib/queries";
import type { Dashboard } from "@/lib/types";
import { EmptyState, Panel, StatusBadge } from "@/components/common";
import { DonationRow, IncomingRow, OutgoingRow } from "@/components/RecordRows";

const ACTIONS = [
  { to: "/barang-masuk", label: "Tambah Barang Masuk", icon: ArrowDownToLine, testid: "quick-add-incoming-button" },
  { to: "/barang-keluar", label: "Tambah Barang Keluar", icon: ArrowUpFromLine, testid: "quick-add-outgoing-button" },
  { to: "/sumbangan", label: "Catat Sumbangan", icon: HandCoins, testid: "quick-add-donation-button" },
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

  const cards = [
    { label: "Jenis Barang Tersedia", value: d ? `${d.item_types}` : "–", icon: Package, cls: "bg-[#E8F5E9] text-[#1B5E3C]", testid: "stat-item-types" },
    { label: "Barang Masuk Bulan Ini", value: d ? `${d.incoming_month}` : "–", icon: ArrowDownToLine, cls: "bg-[#E8F5E9] text-[#1B5E3C]", testid: "stat-incoming-month" },
    { label: "Barang Keluar Bulan Ini", value: d ? `${d.outgoing_month}` : "–", icon: ArrowUpFromLine, cls: "bg-[#FEF3C7] text-[#92400E]", testid: "stat-outgoing-month" },
    { label: "Total Sumbangan Bulan Ini", value: d ? formatRupiah(d.donation_month) : "–", icon: HandCoins, cls: "bg-[#E0F2FE] text-[#075985]", testid: "stat-donation-month" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[26px] leading-tight font-bold sm:text-[34px]" data-testid="page-title">
          Selamat Datang di Karya Kasih Jakarta
        </h1>
        <p className="mt-1 text-lg text-[#40594B]">Sistem Informasi Barang dan Sumbangan.</p>
        <p className="mt-1 text-base text-[#4A6154]">Halo, {user.full_name}. Apa yang ingin Anda catat hari ini?</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {ACTIONS.map((a) => (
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

      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Barang Masuk Terbaru" link="/riwayat?tab=masuk" testid="recent-incoming">
          {d?.recent_incoming.length ? d.recent_incoming.map((r) => <IncomingRow key={r.id} r={r} />) : <EmptyState text="Belum ada barang masuk." />}
        </Section>
        <Section title="Barang Keluar Terbaru" link="/riwayat?tab=keluar" testid="recent-outgoing">
          {d?.recent_outgoing.length ? d.recent_outgoing.map((r) => <OutgoingRow key={r.id} r={r} />) : <EmptyState text="Belum ada barang keluar." />}
        </Section>
      </div>
      <Section title="Sumbangan Terbaru" link="/sumbangan" testid="recent-donations">
        {d?.recent_donations.length ? d.recent_donations.map((r) => <DonationRow key={r.id} r={r} />) : <EmptyState text="Belum ada sumbangan." />}
      </Section>
    </div>
  );
}
