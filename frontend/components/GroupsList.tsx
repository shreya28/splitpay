"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, formatINR, type GroupDetail, type GroupSummary } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { ErrorNote, Modal, Spinner } from "./ui";

export function GroupsList() {
  const router = useRouter();
  const { data: groups, error, loading } = useApi<GroupSummary[]>("/groups", { pollMs: 15000 });
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function createGroup(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setFormError(null);
    try {
      const g = await api<GroupDetail>("/groups", {
        method: "POST",
        body: { name: new FormData(e.currentTarget).get("name") },
      });
      router.push(`/groups/${g.id}`);
    } catch (err) {
      setFormError((err as Error).message);
      setBusy(false);
    }
  }

  const owed = groups?.reduce((s, g) => s + Math.max(g.my_balance_paise, 0), 0) ?? 0;
  const owe = groups?.reduce((s, g) => s + Math.min(g.my_balance_paise, 0), 0) ?? 0;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Your groups</h1>
          <p className="mt-1 text-sm text-ink-2">Flats, trips and anything else you split.</p>
        </div>
        <button className="btn-primary" onClick={() => setOpen(true)}>+ New group</button>
      </div>

      {groups && groups.length > 0 && (
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <div className="card bg-brand-soft/60 p-4">
            <p className="text-sm text-ink-2">You get back</p>
            <p className="tabular mt-1 text-2xl font-bold text-brand">{formatINR(owed)}</p>
          </div>
          <div className="card bg-owe-soft/60 p-4">
            <p className="text-sm text-ink-2">You owe</p>
            <p className="tabular mt-1 text-2xl font-bold text-owe">{formatINR(Math.abs(owe))}</p>
          </div>
        </div>
      )}

      <div className="mt-6">
        {loading && !groups ? (
          <Spinner />
        ) : error ? (
          <ErrorNote message={error.message} />
        ) : groups!.length === 0 ? (
          <div className="card flex flex-col items-center px-6 py-16 text-center">
            <p className="text-lg font-semibold">No groups yet</p>
            <p className="mt-1 max-w-sm text-sm text-ink-2">
              Create a group for your flat or next trip, then share the invite link with everyone.
            </p>
            <button className="btn-primary mt-6" onClick={() => setOpen(true)}>Create your first group</button>
          </div>
        ) : (
          <ul className="card divide-y divide-line overflow-hidden">
            {groups!.map((g) => (
              <li key={g.id}>
                <Link href={`/groups/${g.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-surface">
                  <span className="grid size-11 place-items-center rounded-xl bg-surface text-lg font-bold text-ink-2">
                    {g.name[0]?.toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{g.name}</p>
                    <p className="text-sm text-ink-3">{g.member_count} {g.member_count === 1 ? "person" : "people"}</p>
                  </div>
                  <div className="text-right">
                    {g.my_balance_paise === 0 ? (
                      <span className="text-sm text-ink-3">settled up</span>
                    ) : (
                      <>
                        <p className="text-xs text-ink-3">{g.my_balance_paise > 0 ? "you get back" : "you owe"}</p>
                        <BalanceAmount paise={g.my_balance_paise} />
                      </>
                    )}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="New group">
        <form onSubmit={createGroup} className="space-y-4">
          <div>
            <label className="label" htmlFor="group-name">Group name</label>
            <input id="group-name" name="name" className="input" required maxLength={80} placeholder="Flat 302, Goa Trip…" autoFocus />
          </div>
          <ErrorNote message={formError} />
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={busy}>{busy ? "Creating…" : "Create group"}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function BalanceAmount({ paise }: { paise: number }) {
  return (
    <p className={`tabular font-semibold ${paise > 0 ? "text-brand" : "text-owe"}`}>{formatINR(Math.abs(paise))}</p>
  );
}
