import type { ReactNode } from "react";
import { HeartHandshake, Inbox, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { StockStatus } from "@/lib/types";

export const inputCls = "h-12 rounded-xl bg-white px-4 text-base md:text-base border-[#C9D6CE]";
export const btnPrimary = "h-12 rounded-xl bg-[#2E7D5B] px-6 text-base font-semibold text-white hover:bg-[#24664A]";
export const btnSecondary = "h-12 rounded-xl border border-[#C9D6CE] bg-white px-5 text-base font-semibold text-[#14261C] hover:bg-[#EAF2EC]";
export const btnDanger = "h-12 rounded-xl bg-[#B91C1C] px-5 text-base font-semibold text-white hover:bg-[#991B1B]";

export function Logo({ size = "md" }: { size?: "md" | "lg" }) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-2xl bg-[#E8F5E9] text-[#2E7D5B]",
        size === "lg" ? "size-20" : "size-11",
      )}
      aria-hidden
    >
      <HeartHandshake className={size === "lg" ? "size-11" : "size-6"} strokeWidth={1.8} />
    </div>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-[28px] leading-tight font-bold text-[#14261C] sm:text-[32px]" data-testid="page-title">
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-base text-[#40594B]">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Panel({ children, className, ...rest }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("rounded-2xl border border-[#D8E2DC] bg-white p-5 sm:p-6", className)} {...rest}>
      {children}
    </div>
  );
}

export function Field({ label, hint, children, htmlFor }: { label: string; hint?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={htmlFor} className="text-base font-semibold text-[#14261C]">
        {label}
        {hint && <span className="ml-1 font-normal text-[#4A6154]">{hint}</span>}
      </label>
      {children}
    </div>
  );
}

export function NativeSelect({
  value, onChange, options, placeholder, id, testid, disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
  id?: string;
  testid?: string;
  disabled?: boolean;
}) {
  return (
    <select
      id={id}
      data-testid={testid}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className="h-12 w-full rounded-xl border border-[#C9D6CE] bg-white px-4 text-base text-[#14261C] outline-none focus-visible:ring-3 focus-visible:ring-[#2E7D5B]/40 disabled:bg-[#F4F7F5]"
    >
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

const STATUS: Record<StockStatus, { label: string; cls: string }> = {
  cukup: { label: "Stok Cukup", cls: "bg-[#DCFCE7] text-[#166534]" },
  menipis: { label: "Stok Menipis", cls: "bg-[#FEF3C7] text-[#92400E]" },
  habis: { label: "Habis", cls: "bg-[#FEE2E2] text-[#991B1B]" },
};

export function StatusBadge({ status, testid }: { status: StockStatus; testid?: string }) {
  const s = STATUS[status];
  return (
    <span data-testid={testid} className={cn("inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold", s.cls)}>
      {s.label}
    </span>
  );
}

export function EmptyState({ text, testid }: { text: string; testid?: string }) {
  return (
    <div data-testid={testid} className="flex flex-col items-center gap-2 rounded-xl bg-[#F4F7F5] px-4 py-8 text-center text-base text-[#40594B]">
      <Inbox className="size-8 text-[#7A9585]" />
      {text}
    </div>
  );
}

export function ConfirmDialog({
  open, onOpenChange, title, description, confirmLabel = "Ya, Hapus", onConfirm, pending,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => void;
  pending?: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" data-testid="confirm-dialog">
        <DialogHeader>
          <DialogTitle className="text-xl">{title}</DialogTitle>
          <DialogDescription className="text-base text-[#40594B]">{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-3">
          <Button className={btnSecondary} onClick={() => onOpenChange(false)} data-testid="confirm-cancel-button">
            Batal
          </Button>
          <Button className={btnDanger} onClick={onConfirm} disabled={pending} data-testid="confirm-yes-button">
            {pending ? "Menghapus..." : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function Restricted({ allowed, children }: { allowed: boolean; children: ReactNode }) {
  if (allowed) return <>{children}</>;
  return (
    <Panel className="flex flex-col items-center gap-3 py-10 text-center" data-testid="no-access-message">
      <Lock className="size-10 text-[#5C7366]" />
      <p className="text-xl font-bold">Anda belum memiliki akses ke halaman ini</p>
      <p className="text-base text-[#40594B]">Silakan hubungi Ketua jika Anda memerlukan akses.</p>
    </Panel>
  );
}
