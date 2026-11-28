"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useState } from "react";
import { api, formatINR, timeAgo, type Activity, type Balances, type Expense, type GroupDetail } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { AddExpenseForm } from "./AddExpenseForm";
import { useMe } from "./AppShell";
import { SettleUp } from "./SettleUp";
import { Amount, Avatar, ErrorNote, Modal, Spinner } from "./ui";

type Tab = "expenses" | "settle" | "activity";
const POLL_MS = 8000;

export function GroupView() {
  const { id } = useParams<{ id: string }>();
  const { me } = useMe();
  const base = `/groups/${Number(id)}`;
  const group = useApi<GroupDetail>(base, { pollMs: POLL_MS });
  const expenses = useApi<Expense[]>(`${base}/expenses`, { pollMs: POLL_MS });
  const balances = useApi<Balances>(`${base}/balances`, { pollMs: POLL_MS });
  const activity = useApi<Activity[]>(`${base}/activity`, { pollMs: POLL_MS });
  const [tab, setTab] = useState<Tab>("expenses");
  const [adding, setAdding] = useState(false);
  const [inviting, setInviting] = useState(false);

  const { reload: r1 } = group;
  const { reload: r2 } = expenses;
  const { reload: r3 } = balances;
  const { reload: r4 } = activity;
  const reloadAll = useCallback(() => {
    r1();
    r2();
    r3();
    r4();
  }, [r1, r2, r3, r4]);

  if (group.error) {
    return (
      <div className="mx-auto max-w-md space-y-4 text-center">
        <ErrorNote message={group.error.message} />
        <Link href="/groups" className="btn-ghost">Back to groups</Link>
      </div>
    );
  }
  if (!group.data || !balances.data) return <Spinner />;

  const g = group.data;
  const byId = new Map(g.members.map((m) => [m.id, m]));
  const myBalance = balances.data.balances.find((b) => b.user_id === me.id)?.net_paise ?? 0;
  const pendingForMe = balances.data.pending.filter((p) => p.to_user_id === me.id).length;

  return (
    <div>
      <Link href="/groups" className="text-sm text-ink-3 hover:text-ink">← All groups</Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{g.name}</h1>
          <div className="mt-2 flex items-center gap-2">
            <div className="flex -space-x-2">
              {g.members.slice(0, 6).map((m) => (
                <span key={m.id} className="rounded-full ring-2 ring-white" title={m.name}>
                  <Avatar name={m.name} id={m.id} size={28} />
                </span>
              ))}
            </div>
            <span className="text-sm text-ink-2">{g.members.length} {g.members.length === 1 ? "person" : "people"}</span>
            <button onClick={() => setInviting(true)} className="ml-1 text-sm font-semibold text-brand hover:underline">
              + Invite
            </button>
          </div>
        </div>
        <button className="btn-primary" onClick={() => setAdding(true)}>+ Add expense</button>
      </div>

      <div className={`mt-6 rounded-2xl p-5 ${myBalance > 0 ? "bg-brand-soft" : myBalance < 0 ? "bg-owe-soft" : "bg-surface"}`}>
        {myBalance === 0 ? (
          <p className="font-medium text-ink-2">You&apos;re all settled up in this group.</p>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-ink-2">
              {myBalance > 0 ? "Overall, you get back " : "Overall, you owe "}
              <Amount paise={myBalance} className="text-2xl" />
            </p>
            {myBalance < 0 && (
              <button className="btn-primary" onClick={() => setTab("settle")}>Settle up</button>
            )}
          </div>
        )}
      </div>

      <div className="mt-6 flex gap-1 border-b border-line" role="tablist">
        {([
          ["expenses", "Expenses"],
          ["settle", "Balances & settle up"],
          ["activity", "Activity"],
        ] as [Tab, string][]).map(([t, label]) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            className={`-mb-px border-b-2 px-3 py-2.5 text-sm font-semibold transition ${
              tab === t ? "border-brand text-ink" : "border-transparent text-ink-3 hover:text-ink"
            }`}>
            {label}
            {t === "settle" && pendingForMe > 0 && (
              <span className="ml-1.5 rounded-full bg-owe px-1.5 py-0.5 text-xs text-white">{pendingForMe}</span>
            )}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {tab === "expenses" && (
          <ExpenseList expenses={expenses.data} groupId={g.id} meId={me.id} names={byId} onChange={reloadAll}
            onAdd={() => setAdding(true)} />
        )}
        {tab === "settle" && (
          <SettleUp groupId={g.id} balances={balances.data} members={g.members} meId={me.id} onChange={reloadAll} />
        )}
        {tab === "activity" && (
          <ul className="card divide-y divide-line">
            {(activity.data ?? []).map((a) => (
              <li key={a.id} className="flex items-start gap-3 px-5 py-3.5">
                <Avatar name={byId.get(a.actor_id)?.name ?? "?"} id={a.actor_id} size={28} />
                <p className="flex-1 text-sm">{a.message}</p>
                <span className="shrink-0 text-xs text-ink-3">{timeAgo(a.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Modal open={adding} onClose={() => setAdding(false)} title="Add an expense">
        <AddExpenseForm groupId={g.id} members={g.members} meId={me.id}
          onDone={() => { setAdding(false); reloadAll(); }} />
      </Modal>
      <Modal open={inviting} onClose={() => setInviting(false)} title={`Invite people to ${g.name}`}>
        <InvitePanel code={g.invite_code} groupName={g.name} />
      </Modal>
    </div>
  );
}

function ExpenseList({
  expenses, groupId, meId, names, onChange, onAdd,
}: {
  expenses: Expense[] | undefined;
  groupId: number;
  meId: number;
  names: Map<number, { name: string }>;
  onChange: () => void;
  onAdd: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  if (!expenses) return <Spinner />;
  if (expenses.length === 0) {
    return (
      <div className="card flex flex-col items-center px-6 py-14 text-center">
        <p className="font-semibold">No expenses yet</p>
        <p className="mt-1 text-sm text-ink-2">Add the first one: rent, groceries, a cab, anything shared.</p>
        <button className="btn-primary mt-5" onClick={onAdd}>+ Add expense</button>
      </div>
    );
  }

  async function remove(e: Expense) {
    if (!window.confirm(`Delete “${e.description}” (${formatINR(e.amount_paise)})? Everyone's balances will update.`)) return;
    setError(null);
    try {
      await api(`/groups/${groupId}/expenses/${e.id}`, { method: "DELETE" });
      onChange();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const who = (id: number) => (id === meId ? "You" : names.get(id)?.name ?? "Someone");

  return (
    <div className="space-y-3">
      <ErrorNote message={error} />
      <ul className="card divide-y divide-line overflow-hidden">
        {expenses.map((e) => {
          const myShare = e.splits.find((s) => s.user_id === meId)?.share_paise ?? 0;
          const mine = e.paid_by === meId ? e.amount_paise - myShare : -myShare;
          const date = new Date(e.created_at);
          return (
            <li key={e.id} className="group flex items-center gap-4 px-5 py-4">
              <div className="w-10 shrink-0 text-center leading-tight text-ink-3">
                <p className="text-[11px] uppercase">{date.toLocaleDateString("en-IN", { month: "short" })}</p>
                <p className="text-lg font-semibold text-ink-2">{date.getDate()}</p>
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{e.description}</p>
                <p className="text-sm text-ink-3">
                  {who(e.paid_by)} paid <span className="tabular">{formatINR(e.amount_paise)}</span>
                  {e.split_type !== "equal" && <span> · split {e.split_type === "exact" ? "by amount" : `by ${e.split_type}`}</span>}
                </p>
              </div>
              <div className="text-right">
                {mine === 0 ? (
                  <p className="text-xs text-ink-3">not involved</p>
                ) : (
                  <>
                    <p className="text-xs text-ink-3">{mine > 0 ? "you lent" : "you owe"}</p>
                    <Amount paise={mine} />
                  </>
                )}
              </div>
              {(e.created_by === meId || e.paid_by === meId) && (
                <button onClick={() => remove(e)} aria-label={`Delete ${e.description}`}
                  className="rounded-lg p-1.5 text-ink-3 opacity-60 hover:bg-owe-soft hover:text-owe group-hover:opacity-100">
                  <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
                    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4h6v3" />
                  </svg>
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function InvitePanel({ code, groupName }: { code: string; groupName: string }) {
  const [copied, setCopied] = useState(false);
  const link = typeof window !== "undefined" ? `${window.location.origin}/join/${code}` : `/join/${code}`;
  const message = `Join "${groupName}" on SplitPay so we can split expenses: ${link}`;

  async function copy() {
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-2">Anyone with this link can join the group after signing in.</p>
      <div className="flex gap-2">
        <input className="input font-mono text-xs" value={link} readOnly onFocus={(e) => e.currentTarget.select()} />
        <button className="btn-primary shrink-0" onClick={copy}>{copied ? "Copied" : "Copy"}</button>
      </div>
      <a className="btn-ghost w-full" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
        Share on WhatsApp
      </a>
    </div>
  );
}
