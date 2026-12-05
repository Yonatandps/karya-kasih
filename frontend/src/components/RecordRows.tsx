import type { ReactNode } from "react";
import { ArrowDownToLine, ArrowUpFromLine, HandCoins } from "lucide-react";
import { formatDate, formatQty, formatRupiah } from "@/lib/format";
import type { Donation, Incoming, Outgoing } from "@/lib/types";

function Row({ icon, iconCls, title, amount, meta, actions, testid }: {
  icon: ReactNode; iconCls: string; title: string; amount: string; meta: string[]; actions?: ReactNode; testid: string;
}) {
  return (
    <div data-testid={testid} className="flex flex-col gap-3 rounded-xl border border-[#E3EBE6] bg-white p-4 sm:flex-row sm:items-center">
      <div className="flex flex-1 items-start gap-3">
        <div className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${iconCls}`}>{icon}</div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <p className="text-base font-bold text-[#14261C] sm:text-lg">{title}</p>
            <p className="text-base font-bold text-[#14261C] sm:text-lg">{amount}</p>
          </div>
          {meta.filter(Boolean).map((m, i) => (
            <p key={i} className="text-sm text-[#4A6154]">{m}</p>
          ))}
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2 sm:justify-end">{actions}</div>}
    </div>
  );
}

export function IncomingRow({ r, actions }: { r: Incoming; actions?: ReactNode }) {
  return (
    <Row
      testid={`incoming-row-${r.id}`}
      icon={<ArrowDownToLine className="size-5" />}
      iconCls="bg-[#E8F5E9] text-[#1B5E3C]"
      title={r.item_name}
      amount={`+${formatQty(r.quantity)} ${r.unit_name}`}
      meta={[
        `${formatDate(r.date)} · ${r.category_name}`,
        r.giver ? `Dari: ${r.giver}` : "",
        `Dicatat oleh ${r.created_by_name}`,
      ]}
      actions={actions}
    />
  );
}

export function OutgoingRow({ r, actions }: { r: Outgoing; actions?: ReactNode }) {
  return (
    <Row
      testid={`outgoing-row-${r.id}`}
      icon={<ArrowUpFromLine className="size-5" />}
      iconCls="bg-[#FEF3C7] text-[#92400E]"
      title={r.item_name}
      amount={`−${formatQty(r.quantity)} ${r.unit_name}`}
      meta={[
        `${formatDate(r.date)} · ${r.reason_name}${r.other_note ? ` (${r.other_note})` : ""}`,
        `Dicatat oleh ${r.created_by_name}`,
      ]}
      actions={actions}
    />
  );
}

export function DonationRow({ r, actions }: { r: Donation; actions?: ReactNode }) {
  return (
    <Row
      testid={`donation-row-${r.id}`}
      icon={<HandCoins className="size-5" />}
      iconCls="bg-[#E0F2FE] text-[#075985]"
      title={r.donor_name}
      amount={formatRupiah(r.amount)}
      meta={[formatDate(r.date), `Dicatat oleh ${r.created_by_name}`]}
      actions={actions}
    />
  );
}
