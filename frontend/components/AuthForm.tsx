"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { ErrorNote, Logo } from "./ui";

/** Only allow redirects to our own pages (no open redirects). */
function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/groups";
}

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isSignup = mode === "signup";

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await api(`/auth/${mode}`, {
        method: "POST",
        body: {
          email: form.get("email"),
          password: form.get("password"),
          ...(isSignup ? { name: form.get("name") } : {}),
        },
      });
      router.replace(next);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const otherHref = `${isSignup ? "/login" : "/signup"}${next !== "/groups" ? `?next=${encodeURIComponent(next)}` : ""}`;

  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-surface px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <div className="card p-6 shadow-sm sm:p-8">
          <h1 className="text-xl font-semibold">{isSignup ? "Create your account" : "Welcome back"}</h1>
          <p className="mt-1 text-sm text-ink-2">
            {isSignup ? "Free forever for groups of friends." : "Log in to see who owes what."}
          </p>
          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            {isSignup && (
              <div>
                <label className="label" htmlFor="name">Your name</label>
                <input id="name" name="name" className="input" required maxLength={80} autoComplete="name" placeholder="Riya Sharma" />
              </div>
            )}
            <div>
              <label className="label" htmlFor="email">Email</label>
              <input id="email" name="email" type="email" className="input" required autoComplete="email" placeholder="you@example.com" />
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <input
                id="password"
                name="password"
                type="password"
                className="input"
                required
                minLength={isSignup ? 8 : 1}
                maxLength={72}
                autoComplete={isSignup ? "new-password" : "current-password"}
                placeholder={isSignup ? "At least 8 characters" : ""}
              />
            </div>
            <ErrorNote message={error} />
            <button type="submit" className="btn-primary w-full" disabled={busy}>
              {busy ? "Please wait…" : isSignup ? "Create account" : "Log in"}
            </button>
          </form>
        </div>
        <p className="mt-6 text-center text-sm text-ink-2">
          {isSignup ? "Already have an account? " : "New to SplitPay? "}
          <Link href={otherHref} className="font-semibold text-brand hover:underline">
            {isSignup ? "Log in" : "Create one"}
          </Link>
        </p>
      </div>
    </div>
  );
}
