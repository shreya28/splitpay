import Link from "next/link";
import { Logo } from "@/components/ui";

const STEPS = [
  { n: "1", title: "Make a group", body: "Flat, trip or office lunch. Share one invite link and everyone's in." },
  { n: "2", title: "Log what you spend", body: "Split equally, by exact amounts, by percentage or by shares. Every paisa adds up." },
  { n: "3", title: "Settle in one tap", body: "SplitPay works out the fewest payments and opens your UPI app with the amount filled in." },
];

const FEATURES = [
  { title: "Fewest payments", body: "A debt-simplifying algorithm turns a tangle of IOUs into at most one payment per person." },
  { title: "UPI-native", body: "One tap opens GPay, PhonePe, Paytm or BHIM. On a laptop, scan a QR code instead." },
  { title: "Paisa-perfect maths", body: "Money is stored as whole paise, so ₹100 split three ways is ₹33.34 + ₹33.33 + ₹33.33. Nothing goes missing." },
  { title: "Nobody pays twice", body: "Marked payments count at once. The receiver confirms, or flags it if the money never arrived." },
  { title: "Full history", body: "Every expense, payment and change is in the activity log, so there's no 'who added this?'" },
  { title: "Live for everyone", body: "Balances refresh for the whole group as people add expenses." },
];

function PhoneMock() {
  const rows = [
    { from: "Karthik", to: "Riya", amt: "₹3,200.00", c: "#c2410c" },
    { from: "Meena", to: "Riya", amt: "₹2,000.00", c: "#9333ea" },
    { from: "Arjun", to: "Riya", amt: "₹200.00", c: "#2563eb" },
  ];
  return (
    <div className="relative mx-auto w-full max-w-sm">
      <div className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-gradient-to-br from-brand/20 via-brand-soft to-transparent blur-2xl" />
      <div className="card overflow-hidden shadow-xl shadow-brand/10">
        <div className="border-b border-line bg-surface px-5 py-4">
          <p className="text-xs font-medium uppercase tracking-wider text-ink-3">Goa Trip · 4 people</p>
          <p className="mt-1 text-lg font-semibold">Settle up in 3 payments</p>
        </div>
        <ul className="divide-y divide-line">
          {rows.map((r) => (
            <li key={r.from} className="flex items-center gap-3 px-5 py-3.5">
              <span className="grid size-9 place-items-center rounded-full text-sm font-semibold text-white" style={{ background: r.c }}>
                {r.from[0]}
              </span>
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium">{r.from} → {r.to}</p>
                <p className="tabular text-ink-3">{r.amt}</p>
              </div>
              <span className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white">Pay via UPI</span>
            </li>
          ))}
        </ul>
        <p className="border-t border-line px-5 py-3 text-xs text-ink-3">Without simplifying: up to 6 separate transfers.</p>
      </div>
    </div>
  );
}

export default function Landing() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Logo />
        <nav className="flex items-center gap-2">
          <Link href="/login" className="btn text-ink-2 hover:text-ink">Log in</Link>
          <Link href="/signup" className="btn-primary">Get started</Link>
        </nav>
      </header>

      <main className="flex-1">
        <section className="mx-auto grid max-w-6xl items-center gap-14 px-4 pt-10 pb-20 sm:px-6 lg:grid-cols-2 lg:pt-16">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-dark">
              Built for UPI · Free to use
            </p>
            <h1 className="mt-5 text-4xl font-bold tracking-tight text-balance sm:text-5xl lg:text-6xl">
              Split bills.<br />
              <span className="text-brand">Settle in one tap.</span>
            </h1>
            <p className="mt-5 max-w-lg text-lg text-ink-2 text-pretty">
              Track shared costs with flatmates, friends and trips. SplitPay works out who owes whom with the fewest
              payments, then opens your UPI app with everything filled in.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/signup" className="btn-primary px-6 py-3 text-base">Create a free account</Link>
              <a href="#how" className="btn-ghost px-6 py-3 text-base">See how it works</a>
            </div>
            <p className="mt-4 text-sm text-ink-3">No card needed. SplitPay never touches your money.</p>
          </div>
          <PhoneMock />
        </section>

        <section id="how" className="border-y border-line bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <h2 className="text-3xl font-bold tracking-tight">How it works</h2>
            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {STEPS.map((s) => (
                <div key={s.n} className="card p-6">
                  <span className="grid size-9 place-items-center rounded-full bg-brand text-sm font-bold text-white">{s.n}</span>
                  <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
                  <p className="mt-2 text-ink-2">{s.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <h2 className="text-3xl font-bold tracking-tight">Small details that stop group fights</h2>
          <div className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title}>
                <h3 className="font-semibold">{f.title}</h3>
                <p className="mt-1.5 text-ink-2">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <div className="rounded-3xl bg-ink px-6 py-12 text-center text-white sm:px-12">
            <h2 className="text-3xl font-bold tracking-tight">Your money stays in your bank</h2>
            <p className="mx-auto mt-3 max-w-2xl text-white/70">
              SplitPay only keeps the record. Payments happen in your own UPI app and you approve them with your own PIN.
              We never see your bank details or hold a single rupee.
            </p>
            <Link href="/signup" className="btn mt-8 bg-white px-6 py-3 text-base text-ink hover:bg-brand-soft">
              Start your first group
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-sm text-ink-3 sm:px-6">
          <Logo />
          <p>Made in India for flatmates, friends and trips.</p>
        </div>
      </footer>
    </div>
  );
}
