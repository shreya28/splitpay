"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, type InvitePreview } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { ErrorNote, Spinner } from "./ui";

export function JoinGroup() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();
  const { data, error } = useApi<InvitePreview>(`/invites/${encodeURIComponent(code)}`);
  const [busy, setBusy] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  useEffect(() => {
    if (data?.already_member) router.replace(`/groups/${data.group_id}`);
  }, [data, router]);

  async function join() {
    setBusy(true);
    try {
      await api(`/invites/${encodeURIComponent(code)}/join`, { method: "POST" });
      router.replace(`/groups/${data!.group_id}`);
    } catch (err) {
      setJoinError((err as Error).message);
      setBusy(false);
    }
  }

  if (error) return <div className="mx-auto max-w-md"><ErrorNote message={error.message} /></div>;
  if (!data || data.already_member) return <Spinner />;

  return (
    <div className="card mx-auto max-w-md p-8 text-center">
      <p className="text-sm text-ink-3">You&apos;ve been invited to</p>
      <h1 className="mt-1 text-2xl font-bold">{data.group_name}</h1>
      <p className="mt-1 text-sm text-ink-2">
        {data.member_count} {data.member_count === 1 ? "person" : "people"} already here
      </p>
      <div className="mt-6 space-y-3">
        <ErrorNote message={joinError} />
        <button className="btn-primary w-full" onClick={join} disabled={busy}>
          {busy ? "Joining…" : "Join group"}
        </button>
      </div>
    </div>
  );
}
