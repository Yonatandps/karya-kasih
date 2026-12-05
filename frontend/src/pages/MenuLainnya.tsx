import { Link } from "react-router-dom";
import { ChevronRight, LogOut } from "lucide-react";
import { NAV } from "@/components/AppLayout";
import { PageHeader } from "@/components/common";
import { endSession } from "@/lib/session";
import { useUser } from "@/lib/queries";

export default function MenuLainnya() {
  const user = useUser();
  const items = NAV.filter((n) => !n.admin || user.role === "admin");
  return (
    <div>
      <PageHeader title="Menu" subtitle={`Masuk sebagai ${user.full_name} (${user.role === "admin" ? "Admin" : "Petugas"})`} />
      <div className="flex flex-col gap-3" data-testid="more-menu">
        {items.map((n) => (
          <Link
            key={n.to}
            to={n.to}
            data-testid={`more-${n.testid}`}
            className="flex min-h-16 items-center gap-4 rounded-2xl border border-[#D8E2DC] bg-white px-5 text-lg font-semibold transition-colors duration-150 hover:bg-[#EAF2EC]"
          >
            <span className="flex size-11 items-center justify-center rounded-xl bg-[#E8F5E9] text-[#1B5E3C]"><n.icon className="size-6" /></span>
            <span className="flex-1">{n.label}</span>
            <ChevronRight className="size-5 text-[#5C7366]" />
          </Link>
        ))}
        <button
          onClick={() => endSession()}
          data-testid="more-logout-button"
          className="mt-3 flex min-h-16 items-center gap-4 rounded-2xl border border-[#F3B4B4] bg-white px-5 text-lg font-semibold text-[#B91C1C] transition-colors duration-150 hover:bg-[#FEE2E2]"
        >
          <span className="flex size-11 items-center justify-center rounded-xl bg-[#FEE2E2]"><LogOut className="size-6" /></span>
          Keluar dari Akun
        </button>
      </div>
    </div>
  );
}
