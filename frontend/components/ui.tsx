"use client";

import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { formatINR, initials } from "@/lib/api";

export function Logo({ href = "/", compact = false }: { href?: string; compact?: boolean }) {
  return (
    <Link href={href} className="flex items-center gap-2 font-semibold tracking-tight text-ink">
      <span className="grid size-8 place-items-center rounded-lg bg-brand text-white" aria-hidden>
        <svg viewBox="0 0 24 24" className="size-4.5" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round">
          <path d="M7 7h10M7 12h10M7 17h6" />
          <path d="M16 15l3 2-3 2" />
        </svg>
      </span>
      <span className={compact ? "hidden sm:inline" : ""}>SplitPay</span>
    </Link>
  );
}

const AVATAR_COLOURS = ["#0a7f5a", "#2563eb", "#9333ea", "#c2410c", "#0891b2", "#be123c", "#4d7c0f", "#a16207"];

export function Avatar({ name, id, size = 36 }: { name: string; id: number; size?: number }) {
  return (
    <span
      className="inline-grid shrink-0 place-items-center rounded-full font-semibold text-white"
      style={{ width: size, height: size, fontSize: size * 0.38, background: AVATAR_COLOURS[id % AVATAR_COLOURS.length] }}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}

/** Green when you're owed, orange when you owe, grey when settled. */
export function Amount({ paise, className = "" }: { paise: number; className?: string }) {
  const tone = paise > 0 ? "text-brand" : paise < 0 ? "text-owe" : "text-ink-3";
  return <span className={`tabular font-semibold ${tone} ${className}`}>{formatINR(Math.abs(paise))}</span>;
}

export function BalanceLabel({ paise }: { paise: number }) {
  if (paise === 0) return <span className="text-sm text-ink-3">settled up</span>;
  return (
    <span className="text-sm">
      <span className="text-ink-2">{paise > 0 ? "gets back " : "owes "}</span>
      <Amount paise={paise} />
    </span>
  );
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // Content mounts before showModal(), so React's autoFocus misses it. Focus the first field.
      d.querySelector<HTMLElement>("input:not([disabled]), select, textarea")?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl p-0 shadow-2xl backdrop:bg-ink/40 backdrop:backdrop-blur-[2px]"
    >
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <h2 className="text-base font-semibold">{title}</h2>
        <button onClick={onClose} className="rounded-lg p-1 text-ink-3 hover:bg-surface hover:text-ink" aria-label="Close">
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <div className="max-h-[75vh] overflow-y-auto px-5 py-4">{open && children}</div>
    </dialog>
  );
}

export function ErrorNote({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-xl bg-owe-soft px-3.5 py-2.5 text-sm text-owe">
      {message}
    </p>
  );
}

export function Spinner({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-ink-3" role="status">
      <span className="size-4 animate-spin rounded-full border-2 border-line border-t-brand" />
      {label}
    </div>
  );
}
