"use client";

import { useState } from "react";
import { api, type User } from "@/lib/api";
import { useMe } from "./AppShell";
import { ErrorNote } from "./ui";

export function Settings() {
  const { me, reloadMe } = useMe();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await api<User>("/auth/me", {
        method: "PATCH",
        body: { name: form.get("name"), upi_id: String(form.get("upi_id") ?? "").trim() },
      });
      reloadMe();
      setSaved(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-lg">
      <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
      <form onSubmit={save} className="card mt-6 space-y-5 p-6">
        <div>
          <label className="label" htmlFor="name">Name</label>
          <input id="name" name="name" className="input" defaultValue={me.name} required maxLength={80} />
        </div>
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" className="input bg-surface text-ink-3" value={me.email} disabled />
        </div>
        <div>
          <label className="label" htmlFor="upi_id">UPI ID</label>
          <input
            id="upi_id"
            name="upi_id"
            className="input font-mono"
            defaultValue={me.upi_id ?? ""}
            placeholder="yourname@okaxis"
            maxLength={100}
            autoCapitalize="none"
            spellCheck={false}
          />
          <p className="mt-1.5 text-xs text-ink-3">
            Friends in your groups see this so they can pay you. You&apos;ll find it in GPay, PhonePe or Paytm under your profile.
          </p>
        </div>
        <ErrorNote message={error} />
        {saved && <p className="rounded-xl bg-brand-soft px-3.5 py-2.5 text-sm text-brand-dark">Saved.</p>}
        <button className="btn-primary" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
      </form>
    </div>
  );
}
