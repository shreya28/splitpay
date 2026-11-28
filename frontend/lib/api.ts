// Typed client for the SplitPay API. All money values are integer paise.

export type User = { id: number; email: string; name: string; upi_id: string | null };
export type Member = { id: number; name: string; upi_id: string | null };
export type GroupSummary = { id: number; name: string; member_count: number; my_balance_paise: number };
export type GroupDetail = { id: number; name: string; invite_code: string; created_by: number; members: Member[] };
export type InvitePreview = { group_id: number; group_name: string; member_count: number; already_member: boolean };
export type SplitType = "equal" | "exact" | "percent" | "shares";
export type Expense = {
  id: number;
  description: string;
  amount_paise: number;
  paid_by: number;
  split_type: SplitType;
  created_by: number;
  created_at: string;
  splits: { user_id: number; share_paise: number }[];
};
export type Settlement = {
  id: number;
  group_id: number;
  from_user_id: number;
  to_user_id: number;
  amount_paise: number;
  status: "pending" | "confirmed" | "rejected" | "cancelled";
  created_at: string;
  resolved_at: string | null;
};
export type Suggestion = { from_user_id: number; to_user_id: number; amount_paise: number; upi_link: string | null };
export type Balances = {
  balances: { user_id: number; net_paise: number }[];
  suggestions: Suggestion[];
  pending: Settlement[];
};
export type Activity = { id: number; actor_id: number; message: string; created_at: string };

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function errorMessage(body: unknown, status: number): string {
  const detail = (body as { detail?: unknown })?.detail;
  if (typeof detail === "string") return detail;
  // FastAPI validation errors: [{loc, msg}, ...]
  if (Array.isArray(detail) && detail[0]?.msg) {
    return String(detail[0].msg).replace(/^Value error, /, "");
  }
  return status >= 500 ? "Something went wrong on our side. Please try again." : "Request failed.";
}

export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: init?.method ?? "GET",
    headers: init?.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    credentials: "same-origin",
    cache: "no-store",
  });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, errorMessage(body, res.status));
  return body as T;
}

/** 12345678 -> "₹1,23,456.78" (Indian lakh/crore grouping). */
export function formatINR(paise: number, opts: { sign?: boolean } = {}): string {
  const neg = paise < 0;
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / 100).toLocaleString("en-IN");
  const p = String(abs % 100).padStart(2, "0");
  const prefix = neg ? "-" : opts.sign && paise > 0 ? "+" : "";
  return `${prefix}₹${rupees}.${p}`;
}

/** Parse "1,234.5" -> 123450 paise without floats. Returns null if invalid. */
export function parseRupees(input: string): number | null {
  const s = input.replace(/[,\s₹]/g, "");
  const m = /^(\d{1,9})(?:\.(\d{0,2}))?$/.exec(s);
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

export function timeAgo(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}
