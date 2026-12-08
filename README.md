# Mac Internal Frontend

Standalone Next.js app for internal organization modules. The first module is the HR workspace.

## Local Run

```bash
npm install
npm run dev
```

Open `http://localhost:3001/hr`.

The browser should call the same-origin `/api/backend/*` proxy. The proxy forwards requests to the backend URL configured in `.env.local`.
The checked-in local default points that proxy to `http://localhost:8080/api/v1`.

## Vercel

Vercel deployments should still expose `/api/backend/*` to the browser; the server-side proxy forwards to the Google Cloud backend:

```bash
https://connectors.machanas.com/api/v1
```

Do not set `NEXT_PUBLIC_INTERNAL_API_BASE` to the backend origin in Vercel. Leave it unset or set it to `/api/backend` so refresh cookies remain same-origin with the frontend.

## Financial scenarios and projections

Open `/finance/scenarios` from Financial Cockpit → Scenarios & Projections. The first goal is prefilled with profitability, cash runway and minimum equity planning. Users can describe another goal, override financial assumptions, run an analysis, compare AI-proposed paths, and reopen saved runs. Editing assumptions clears the previous output so it cannot be mistaken for the current scenario.

The companion MacProc backend must include `app/api/v1/pgvector/finance_projections.py`, its router registration, and `app/services/finance_projection_engine.py`. It exposes finance-authorized `GET /api/v1/pgvector/finance/projection-baseline` and `POST /api/v1/pgvector/finance/projection-analyze`. Saved runs use the existing `/finance/scenarios` API and `finance.financial_scenarios` table; no new migration is required. Restart/redeploy the backend and deploy the frontend together.

AI uses the backend's existing `OPENAI_API_KEY` and `OPENAI_MODEL` configuration. No AI credentials reach the browser. A missing key or failed AI response leaves the deterministic projection available with an explicit status. AI parameter suggestions are validated and recalculated by the backend before display.

The baseline combines latest active INR account balances, three completed calendar months of bank activity, customer order receivables, vendor payment dues, and institutional/personal loan registers. Receipt/purchase averages are cash-based planning proxies. Opening receivables/payables affect cash only; principal repayments are capped at outstanding principal and excluded from profit. New sales are collected in the same or following month. Historical interest and principal defaults need confirmation against contractual maturities. Cash reserve, collection assumptions, funding horizon and extra cash costs are editable. Equity is the amount needed now to keep the lowest projected cash balance at the chosen reserve; it does not estimate valuation or dilution.

Backend regression checks: `.venv/bin/python tests/test_finance_projection_engine.py`.

### Manual cash balance including sweep FDs

The bank cash editor at the top of Scenarios & Projections accepts a combined operating balance plus available sweep FDs and an **as of** date. **Save balance & date** persists a finance-authorized entry in the existing scenario store (kind `cash_balance_override_v1`); this total replaces the imported operating balance until **Use imported balance** is selected. Bank transactions and statement balances remain intact. Future dates and non-finite amounts are rejected. Analyses retain the balance amount/date used, and editing cash clears previous results before recalculation. Unsaved cash edits apply only to the scenario being analyzed.

The companion backend adds `PUT /api/v1/pgvector/finance/projection-cash-balance`. No migration is needed. Tests: `.venv/bin/python tests/test_finance_projection_cash_balance.py`.
