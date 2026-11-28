# SplitPay

**Split group expenses. Settle up in one tap with UPI.**

SplitPay tracks shared costs for flatmates, trips and friend groups, works out who owes whom with the
fewest possible payments, and opens the payer's UPI app (GPay, PhonePe, Paytm, BHIM) with the payee, amount
and note already filled in. On a laptop it shows a UPI QR code instead.

SplitPay never moves money. It keeps the record; payments happen in the user's own UPI app, approved with
their own PIN.

---

## Features

- **Groups with invite links:** create a group and share one link (with a WhatsApp share button).
- **Four split types:** equally, exact amounts, percentages, or shares (e.g. 2 nights vs 1 night).
- **Paisa-perfect maths:** all money is integer paise; splits use the largest-remainder method so
  ₹100 ÷ 3 = ₹33.34 + ₹33.33 + ₹33.33 and balances always sum to exactly zero.
- **Debt simplification:** a greedy max-creditor / max-debtor algorithm settles a group in at most
  *n − 1* payments.
- **UPI settle-up:** NPCI `upi://pay` deep links on phones, QR code on desktop, copy-UPI-ID fallback.
- **Payment confirmation:** "I've paid" counts at once (so nobody pays twice); the receiver confirms,
  or marks it "not received"; the payer can undo.
- **Activity log:** every expense, deletion and payment is recorded (expenses are soft-deleted).
- **Live-ish updates:** group pages poll every 8 s (paused when the tab is hidden).
- **Mobile-first UI** with Indian number formatting (₹1,23,456.78).

## How settle-up works

```
Goa Trip               paid      share     net
Riya   (hotel ₹8,000)  8,000     2,600   +5,400
Arjun  (dinner ₹2,400) 2,400     2,600     −200
Meena  (cab ₹1,200)    1,200     3,200   −2,000
Karthik                    0     3,200   −3,200

Suggested:  Karthik → Riya ₹3,200 · Meena → Riya ₹2,000 · Arjun → Riya ₹200   (3 payments)
```

`backend/app/money.py` repeatedly matches the biggest debtor with the biggest creditor. Each step clears at
least one person, so it needs at most (people with a non-zero balance − 1) payments. Finding the true minimum
is NP-hard; greedy is optimal or close to it in practice. A fuzz test checks 300 random groups.

## Architecture

```mermaid
flowchart LR
  B[Browser] -->|"pages + /api/*"| N[Next.js 16<br/>App Router]
  N -->|"rewrite /api/* (same origin)"| F[FastAPI]
  F --> P[(PostgreSQL)]
  B -.->|"upi://pay deep link / QR"| U[User's UPI app]
```

- The browser only talks to Next.js. `/api/*` is proxied to FastAPI, so the session cookie is first-party
  (no CORS, no third-party cookies).
- No payment gateway: UPI links hand off to the user's own app, so no money handling or PA licence is needed.

| Layer | Tech |
|---|---|
| Frontend | Next.js 16 (App Router, React 19, React Compiler), TypeScript, Tailwind CSS 4, `qrcode.react` |
| Backend | FastAPI, SQLAlchemy 2, Pydantic 2, PyJWT, bcrypt |
| Database | PostgreSQL 17 |
| Tests / CI | pytest (unit + API + fuzz), ESLint, `tsc`, GitHub Actions |

## Security

- Passwords hashed with bcrypt; login takes the same time whether or not the email exists.
- Session JWT in an **httpOnly, SameSite=Lax** cookie (`Secure` in production), 7-day expiry.
- `JWT_SECRET` comes from the environment; the app refuses to start in production without a 32+ char secret.
- Every group endpoint checks membership; outsiders get `404` so group IDs don't leak.
- Members see each other's names and UPI IDs only, never emails.
- Login and sign-up are rate-limited per IP (in-memory: swap for Redis when running more than one instance).
- Redirect targets after login are restricted to same-site paths (no open redirects).
- Security headers on both servers; API docs are disabled in production.

## Run it locally

Prerequisites: Python 3.13, Node 24, PostgreSQL 17 (e.g. [Postgres.app](https://postgresapp.com) on macOS).

```bash
createdb splitpay && createdb splitpay_test

# backend
cd backend
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env          # then set JWT_SECRET (and DEMO_PASSWORD if you like)
set -a; . ./.env; set +a; .venv/bin/python seed.py   # optional demo data
.venv/bin/uvicorn app.main:app --reload --port 8000

# frontend (new terminal)
cd frontend
npm install
npm run dev                   # http://localhost:3000
```

Demo accounts (fictional, created by `seed.py`): `riya@`, `arjun@`, `meena@`, `karthik@example.com`.
The password is `DEMO_PASSWORD` from your `.env`, or the one `seed.py` prints once.

### With Docker

```bash
cp .env.example .env   # set POSTGRES_PASSWORD and JWT_SECRET
docker compose up --build
```

## Tests

```bash
cd backend && .venv/bin/pytest -q      # uses the splitpay_test database, never the real one
cd frontend && npx tsc --noEmit && npm run lint && npm run build
```

The backend suite covers split maths (including 500-case fuzzing), settle-up correctness (300-group fuzz),
INR formatting, UPI link encoding, auth, rate limiting, access control and the full expense → settle → confirm flow.

## Project structure

```
backend/
  app/
    money.py        # pure split / balance / settle-up logic (no DB)
    upi.py          # UPI deep links + UPI ID validation
    security.py     # bcrypt, JWT cookie, auth + membership checks, rate limiter
    models.py       # SQLAlchemy models (money as integer paise)
    routers/        # auth, groups, expenses, settlements
  tests/
  seed.py
frontend/
  app/              # routes: landing, login, signup, (app)/groups, settings, join
  components/       # GroupView, AddExpenseForm, SettleUp, ...
  lib/              # typed API client, hooks
```

## Roadmap

- Alembic migrations (tables are currently created on startup)
- Edit expenses; recurring expenses (rent, Wi-Fi)
- AI bill scanning (photo → line items)
- Multi-currency trips via a free exchange-rate API
- Reminders, CSV/PDF export, dark mode
- Real-time updates over WebSockets instead of polling

## Known limitations

- UPI deep-link behaviour varies by app; some apps limit pre-filled amounts for person-to-person links. The QR code
  and copy-UPI-ID options are fallbacks. Test on the apps you care about.
- Payment status is self-reported (payer marks, receiver confirms); SplitPay can't see bank transactions.
