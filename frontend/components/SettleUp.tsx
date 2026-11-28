"use client";

import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { api, formatINR, type Balances, type Member, type Suggestion } from "@/lib/api";
import { Avatar, BalanceLabel, ErrorNote, Modal } from "./ui";

function isPhone(): boolean {
  return typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

export function SettleUp({
  groupId,
  balances,
  members,
  meId,
  onChange,
}: {
  groupId: number;
  balances: Balances;
  members: Member[];
  meId: number;
  onChange: () => void;
}) {
  const byId = new Map(members.map((m) => [m.id, m]));
  const name = (id: number) => (id === meId ? "You" : byId.get(id)?.name ?? "Someone");
  const [paying, setPaying] = useState<Suggestion | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function act(path: string) {
    setError(null);
    try {
      await api(path, { method: "POST" });
      onChange();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const sorted = [...balances.balances].sort((a, b) => b.net_paise - a.net_paise);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
      <section className="card p-5">
        <h3 className="font-semibold">Balances</h3>
        <ul className="mt-3 space-y-3">
          {sorted.map((b) => (
            <li key={b.user_id} className="flex items-center gap-3">
              <Avatar name={byId.get(b.user_id)?.name ?? "?"} id={b.user_id} size={32} />
              <span className="flex-1 text-sm font-medium">{name(b.user_id)}</span>
              <BalanceLabel paise={b.net_paise} />
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-4">
        <div className="card p-5">
          <div className="flex items-baseline justify-between">
            <h3 className="font-semibold">Suggested payments</h3>
            {balances.suggestions.length > 0 && (
              <span className="text-xs text-ink-3">
                {balances.suggestions.length} payment{balances.suggestions.length === 1 ? "" : "s"} settles everyone
              </span>
            )}
          </div>
          {balances.suggestions.length === 0 ? (
            <p className="mt-3 rounded-xl bg-brand-soft px-4 py-6 text-center text-sm font-medium text-brand-dark">
              Everyone is settled up 🎉
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {balances.suggestions.map((s) => (
                <li key={`${s.from_user_id}-${s.to_user_id}`} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1 text-sm">
                    <p>
                      <span className="font-semibold">{name(s.from_user_id)}</span>
                      <span className="text-ink-3"> {s.from_user_id === meId ? "pay" : "pays"} </span>
                      <span className="font-semibold">{name(s.to_user_id)}</span>
                    </p>
                    <p className="tabular text-base font-semibold">{formatINR(s.amount_paise)}</p>
                  </div>
                  {s.from_user_id === meId ? (
                    <button className="btn-primary" onClick={() => setPaying(s)}>Settle up</button>
                  ) : s.to_user_id === meId ? (
                    <span className="text-xs text-ink-3">waiting for {name(s.from_user_id)}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>

        {balances.pending.length > 0 && (
          <div className="card p-5">
            <h3 className="font-semibold">Awaiting confirmation</h3>
            <ul className="mt-3 divide-y divide-line">
              {balances.pending.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                  <p className="flex-1">
                    <span className="font-semibold">{name(p.from_user_id)}</span> paid{" "}
                    <span className="font-semibold">{name(p.to_user_id)}</span>{" "}
                    <span className="tabular font-semibold">{formatINR(p.amount_paise)}</span>
                  </p>
                  {p.to_user_id === meId && (
                    <div className="flex gap-2">
                      <button className="btn-primary py-1.5" onClick={() => act(`/settlements/${p.id}/confirm`)}>Got it</button>
                      <button className="btn-ghost py-1.5" onClick={() => act(`/settlements/${p.id}/reject`)}>Not received</button>
                    </div>
                  )}
                  {p.from_user_id === meId && (
                    <button className="btn-ghost py-1.5" onClick={() => act(`/settlements/${p.id}/cancel`)}>Undo</button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        <ErrorNote message={error} />
      </section>

      <Modal open={paying !== null} onClose={() => setPaying(null)} title="Settle up">
        {paying && (
          <PayPanel
            groupId={groupId}
            suggestion={paying}
            payee={byId.get(paying.to_user_id)!}
            onDone={() => {
              setPaying(null);
              onChange();
            }}
          />
        )}
      </Modal>
    </div>
  );
}

function PayPanel({
  groupId,
  suggestion,
  payee,
  onDone,
}: {
  groupId: number;
  suggestion: Suggestion;
  payee: Member;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const phone = isPhone();

  async function markPaid() {
    setBusy(true);
    setError(null);
    try {
      await api(`/groups/${groupId}/settlements`, {
        method: "POST",
        body: { to_user_id: suggestion.to_user_id, amount_paise: suggestion.amount_paise },
      });
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  async function copyUpi() {
    if (!payee.upi_id) return;
    await navigator.clipboard.writeText(payee.upi_id);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-5 text-center">
      <div>
        <p className="text-sm text-ink-2">You pay {payee.name}</p>
        <p className="tabular mt-1 text-3xl font-bold">{formatINR(suggestion.amount_paise)}</p>
      </div>

      {suggestion.upi_link ? (
        <>
          {phone ? (
            <a href={suggestion.upi_link} className="btn-primary w-full py-3 text-base">
              Open UPI app
            </a>
          ) : (
            <div className="mx-auto w-fit rounded-2xl border border-line p-4">
              <QRCodeSVG value={suggestion.upi_link} size={196} marginSize={0} title={`UPI QR code to pay ${payee.name}`} />
              <p className="mt-3 text-xs text-ink-3">Scan with any UPI app</p>
            </div>
          )}
          <button type="button" onClick={copyUpi} className="mx-auto flex items-center gap-2 text-sm text-ink-2 hover:text-ink">
            <span className="font-mono">{payee.upi_id}</span>
            <span className="font-semibold text-brand">{copied ? "Copied" : "Copy"}</span>
          </button>
        </>
      ) : (
        <p className="rounded-xl bg-surface px-4 py-3 text-sm text-ink-2">
          {payee.name} hasn&apos;t added a UPI ID yet. Pay them however you like (cash, bank transfer), then mark it below.
        </p>
      )}

      <div className="border-t border-line pt-5">
        <p className="mb-3 text-sm text-ink-2">Done paying? Let {payee.name} know.</p>
        <ErrorNote message={error} />
        <button className="btn-ghost mt-2 w-full" onClick={markPaid} disabled={busy}>
          {busy ? "Saving…" : `I've paid ${formatINR(suggestion.amount_paise)}`}
        </button>
        <p className="mt-2 text-xs text-ink-3">
          SplitPay never moves money. It only opens your UPI app; you approve the payment there with your PIN.
        </p>
      </div>
    </div>
  );
}
