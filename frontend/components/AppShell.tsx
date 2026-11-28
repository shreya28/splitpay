"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, type ReactNode } from "react";
import { api, type User } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { Avatar, Logo, Spinner } from "./ui";

type MeContext = { me: User; reloadMe: () => void };
const Ctx = createContext<MeContext | null>(null);

export function useMe(): MeContext {
  const v = useContext(Ctx);
  if (!v) throw new Error("useMe must be used inside <AppShell>");
  return v;
}

export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { data: me, error, reload } = useApi<User>("/auth/me");

  useEffect(() => {
    if (error?.status === 401) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [error, pathname, router]);

  async function logout() {
    await api("/auth/logout", { method: "POST" });
    router.replace("/");
    router.refresh();
  }

  if (!me) {
    return error && error.status !== 401 ? (
      <p className="py-16 text-center text-sm text-owe">{error.message}</p>
    ) : (
      <Spinner />
    );
  }

  const nav = [
    { href: "/groups", label: "Groups" },
    { href: "/settings", label: "Settings" },
  ];

  return (
    <Ctx.Provider value={{ me, reloadMe: reload }}>
      <header className="sticky top-0 z-20 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3 sm:gap-4 sm:px-6">
          <Logo href="/groups" compact />
          <nav className="flex gap-1 sm:ml-2">
            {nav.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
                  pathname.startsWith(n.href) ? "bg-surface text-ink" : "text-ink-2 hover:text-ink"
                }`}
              >
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden text-sm text-ink-2 sm:inline">{me.name}</span>
            <Avatar name={me.name} id={me.id} size={32} />
            <button onClick={logout} className="whitespace-nowrap text-sm font-medium text-ink-3 hover:text-ink">
              Log out
            </button>
          </div>
        </div>
      </header>
      {!me.upi_id && !pathname.startsWith("/settings") && (
        <div className="border-b border-amber-200 bg-amber-50">
          <p className="mx-auto max-w-5xl px-4 py-2.5 text-sm text-amber-900 sm:px-6">
            Add your UPI ID so friends can pay you back in one tap.{" "}
            <Link href="/settings" className="font-semibold underline">Add it now</Link>
          </p>
        </div>
      )}
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">{children}</main>
    </Ctx.Provider>
  );
}
