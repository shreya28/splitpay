"use client";

import { useMemo, useState } from "react";
import { api, formatINR, parseRupees, type Member, type SplitType } from "@/lib/api";
import { Avatar, ErrorNote } from "./ui";

const SPLIT_LABELS: Record<SplitType, string> = {
  equal: "Equally",
  exact: "Exact ₹",
  percent: "By %",
  shares: "By shares",
};

/** Convert what the user typed for one person into the API's integer value for this split type. */
function toApiValue(type: SplitType, raw: string): number | null {
  if (type === "shares") return /^\d{1,4}$/.test(raw.trim()) && Number(raw) > 0 ? Number(raw) : null;
  // exact: rupees -> paise. percent: "33.33" -> 3333 basis points (same 2-decimal parsing).
  return parseRupees(raw);
}

export function AddExpenseForm({
  groupId,
  members,
  meId,
  onDone,
}: {
  groupId: number;
  members: Member[];
  meId: number;
  onDone: () => void;
}) {
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [paidBy, setPaidBy] = useState(meId);
  const [type, setType] = useState<SplitType>("equal");
  const [included, setIncluded] = useState<Set<number>>(() => new Set(members.map((m) => m.id)));
  const [values, setValues] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const amountPaise = parseRupees(amount);
  const participants = members.filter((m) => included.has(m.id)).map((m) => m.id);

  const summary = useMemo(() => {
    if (type === "equal" || type === "shares") return null;
    const total = participants.reduce((s, id) => s + (toApiValue(type, values[id] ?? "") ?? 0), 0);
    if (type === "exact") {
      const left = (amountPaise ?? 0) - total;
      return { ok: left === 0, text: left === 0 ? "Adds up ✓" : `${formatINR(Math.abs(left))} ${left > 0 ? "left" : "over"}` };
    }
    const left = 10000 - total;
    return { ok: left === 0, text: left === 0 ? "Adds up to 100% ✓" : `${(Math.abs(left) / 100).toFixed(2)}% ${left > 0 ? "left" : "over"}` };
  }, [type, values, participants, amountPaise]);

  function toggle(id: number) {
    setIncluded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!amountPaise) return setError("Enter an amount, like 450 or 450.50.");
    if (participants.length === 0) return setError("Pick at least one person to split with.");

    let apiValues: Record<number, number> | undefined;
    if (type !== "equal") {
      apiValues = {};
      for (const id of participants) {
        const v = toApiValue(type, values[id] ?? "");
        if (!v) return setError(`Enter a valid ${type === "shares" ? "number of shares" : "value"} for everyone ticked.`);
        apiValues[id] = v;
      }
    }

    setBusy(true);
    try {
      await api(`/groups/${groupId}/expenses`, {
        method: "POST",
        body: { description, amount_paise: amountPaise, paid_by: paidBy, split_type: type, participants, values: apiValues },
      });
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const equalShare = type === "equal" && amountPaise && participants.length ? Math.floor(amountPaise / participants.length) : null;

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
        <div>
          <label className="label" htmlFor="desc">What was it for?</label>
          <input id="desc" className="input" value={description} onChange={(e) => setDescription(e.target.value)}
            required maxLength={120} placeholder="Dinner, groceries, cab…" autoFocus />
        </div>
        <div>
          <label className="label" htmlFor="amount">Amount (₹)</label>
          <input id="amount" className="input tabular" inputMode="decimal" value={amount}
            onChange={(e) => setAmount(e.target.value)} required placeholder="0.00" />
        </div>
      </div>

      <div>
        <label className="label" htmlFor="paid-by">Paid by</label>
        <select id="paid-by" className="input" value={paidBy} onChange={(e) => setPaidBy(Number(e.target.value))}>
          {members.map((m) => (
            <option key={m.id} value={m.id}>{m.id === meId ? `You (${m.name})` : m.name}</option>
          ))}
        </select>
      </div>

      <div>
        <span className="label">Split</span>
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-surface p-1" role="radiogroup" aria-label="Split type">
          {(Object.keys(SPLIT_LABELS) as SplitType[]).map((t) => (
            <button key={t} type="button" role="radio" aria-checked={type === t} onClick={() => setType(t)}
              className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition sm:text-sm ${
                type === t ? "bg-white text-ink shadow-sm" : "text-ink-2 hover:text-ink"
              }`}>
              {SPLIT_LABELS[t]}
            </button>
          ))}
        </div>
      </div>

      <ul className="divide-y divide-line rounded-xl border border-line">
        {members.map((m) => {
          const on = included.has(m.id);
          return (
            <li key={m.id} className="flex items-center gap-3 px-3 py-2.5">
              <input type="checkbox" checked={on} onChange={() => toggle(m.id)} className="size-4 accent-brand"
                aria-label={`Include ${m.name}`} />
              <Avatar name={m.name} id={m.id} size={28} />
              <span className={`flex-1 text-sm ${on ? "" : "text-ink-3 line-through"}`}>
                {m.id === meId ? "You" : m.name}
              </span>
              {on && type === "equal" && equalShare !== null && (
                <span className="tabular text-sm text-ink-2">~{formatINR(equalShare)}</span>
              )}
              {on && type !== "equal" && (
                <div className="flex items-center gap-1.5">
                  {type === "exact" && <span className="text-sm text-ink-3">₹</span>}
                  <input
                    className="input tabular w-24 py-1.5 text-right"
                    inputMode={type === "shares" ? "numeric" : "decimal"}
                    value={values[m.id] ?? ""}
                    onChange={(e) => setValues((v) => ({ ...v, [m.id]: e.target.value }))}
                    placeholder={type === "shares" ? "1" : "0"}
                    aria-label={`${SPLIT_LABELS[type]} for ${m.name}`}
                  />
                  {type === "percent" && <span className="text-sm text-ink-3">%</span>}
                  {type === "shares" && <span className="text-xs text-ink-3">share(s)</span>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {summary && (
        <p className={`text-right text-sm font-medium ${summary.ok ? "text-brand" : "text-owe"}`}>{summary.text}</p>
      )}

      <ErrorNote message={error} />
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-ghost" onClick={onDone}>Cancel</button>
        <button type="submit" className="btn-primary" disabled={busy}>{busy ? "Saving…" : "Add expense"}</button>
      </div>
    </form>
  );
}
