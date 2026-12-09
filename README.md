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

The baseline combines latest active INR account balances, three completed calendar months of bank activity, customer order receivables, vendor payment dues, and institutional/personal loan registers. Business revenue and gross margin come from Accounting Margin by Period over the last three completed months; gross margin is total recorded margin divided by total costed revenue, excluding deals awaiting costs. Bank activity supplies expense and debt-service defaults. Opening receivables/payables affect cash only; principal repayments are capped at outstanding principal and excluded from profit. New sales are collected in the same or following month. Historical interest and principal defaults need confirmation against contractual maturities. Cash reserve, collection assumptions, funding horizon and extra cash costs are editable. Equity is the amount needed now to keep the lowest projected cash balance at the chosen reserve; it does not estimate valuation or dilution.

Backend regression checks: `.venv/bin/python tests/test_finance_projection_engine.py`.

### Manual cash balance including sweep FDs

The bank cash editor at the top of Scenarios & Projections accepts a combined operating balance plus available sweep FDs and an **as of** date. **Save balance & date** persists a finance-authorized entry in the existing scenario store (kind `cash_balance_override_v1`); this total replaces the imported operating balance until **Use imported balance** is selected. Bank transactions and statement balances remain intact. Future dates and non-finite amounts are rejected. Analyses retain the balance amount/date used, and editing cash clears previous results before recalculation. Unsaved cash edits apply only to the scenario being analyzed.

The companion backend adds `PUT /api/v1/pgvector/finance/projection-cash-balance`. No migration is needed. Tests: `.venv/bin/python tests/test_finance_projection_cash_balance.py`.

## MIS P&L

Finance → Monthly P&L follows the row structure of the investor model's **MIS FY2526** worksheet (`gid=259290529`). Monthly and Quarterly tabs select one April–March financial year and include an FY total; Annually compares financial years. The report uses the new finance-authorized `/pgvector/finance/mis-pnl` endpoint and combines the existing Accounting summary API with classified bank operating expenses, without the transaction screen's pagination limit. Approved institutional/personal loan interest is included once; principal, funding and internal transfers are excluded. Invoice revenue, costed revenue, direct COGS and gross margin reuse Accounting Margin by Period; bank supplier payments are not deducted again. Missing-cost revenue is excluded from gross margin; unallocated accounting costs are shown separately under operating expenses. Additional expense rows expose bank charges, other expenses and unclassified debits.

This is a management report combining recorded invoice margins with bank operating expenses, whereas the reference worksheet uses GST-based figures. Accounting-only months with no banking data keep their expenses and combined results unavailable. Non-cash depreciation is unavailable from bank records; EBIT/EBT are left unavailable until a depreciation schedule is supplied, and PAT additionally needs confirmed income tax expense. The final bank-basis management result reports EBITDA plus bank interest income less loan interest, before those missing adjustments. Only explicitly classified income tax cash payments appear on the tax row; generic statutory tax payments are not assumed to be corporate income tax. Unimported months show dashes; imported months are not proof of complete statement coverage.

Checks: `node tests/finance-mis.test.mjs`; backend `.venv/bin/python tests/test_finance_mis.py`.

### Accounting margin source

`GET /pgvector/finance/accounting-margin?group_by=month|quarter|year` delegates directly to the existing `/accounting/summary` handler used by MacProc Accounting. The wrapper preserves both finance authorization and Accounting's SUPERADMIN restriction; the internal-app token remains scoped to finance routes. The historical margin table, MIS P&L gross margin and projection defaults all use that source, with no fallback to bank-receipt minus supplier-payment margins. Saved historical scenario results remain dated snapshots; rerun them to use the new baseline. Backend source-reuse/access tests: `PYTHONPATH=. .venv/bin/python tests/test_finance_accounting_margin.py`.

### Historical averages in scenarios

Projection snapshots retain a six-completed-month history, recent/previous three-month averages, weighted accounting margins, observed revenue/expense changes and historical principal repayment medians. Observed growth is descriptive: the baseline assumes no continuing growth or cost reduction. The page compares history and shows unverified collection timing separately. Historical sensitivities preserve opening cash and dues; a median-debt-payment case is only a sensitivity until lender repayment dates are confirmed. A target path's profit month assumes its entered margin and expense changes from month 1; it is not an implementation schedule. Saved analyses can be opened with `/finance/scenarios?scenario=<saved-id>`.

### Saved scenario outlooks

Scenarios & Projections opens the **Saved outlooks** tab and loads the latest completed snapshot automatically. Each row shows saved time, source date, horizon, runway, minimum equity and profitability. **View outlook** reopens the saved forecast, debt ledger and AI action plan without calling the analysis endpoint. Draft edits and balance changes do not clear saved outlooks. **Create & edit scenario** keeps the input workflow separate; every successful analysis is saved automatically, with a retry action if saving fails.

Reruns retain `assumptions.scenario_key`, including when a scenario is renamed. Add scenario and Use this path create separate scenario identities. Older runs fall back to a normalized scenario name. The backend listing option `latest_outlooks=true` selects the latest completed result per identity before any legacy 50-run cap, excluding cash-balance entries. `include_scenario_id` preserves links to previous snapshots. Earlier runs remain stored; no migration or deletion is needed. Verify grouping with `node tests/projection-outlooks.test.mjs`.

Legacy v1 **monthly operating expenses includes salaries/payroll** in the bank-derived average. V2 separates `monthly_salaries` from `monthly_expenses` (non-payroll overhead). Goods cost, interest and loan principal stay separate. Older stored outlooks retain their original combined-cost assumptions.

Saved outlook rows have **Rename** and **Delete** actions. `PATCH /finance/scenarios/{id}` updates the name across that scenario's saved runs without rerunning analysis or changing forecasts/saved dates. `DELETE` marks all its runs as deleted in JSON metadata; listings and deep links exclude them, so an older run cannot reappear. **Undo delete** calls `POST /finance/scenarios/{id}/restore`. Scenario keys remain stable across renames and all three actions require finance access. Deleted scenarios reject stale-browser saves until restored. There is no schema migration or permanent data removal. Backend integration checks: run `tests/finance-scenario-management.py` with the companion backend virtualenv; every fixture and mutation is rolled back.

### Two-bucket working-capital model (v2)

The v2 form separates monthly salaries from non-payroll overhead, with independent reduction targets. The backend derives the split from the last three completed bank months and uses Accounting Margin by Period for revenue and gross margin. Principal is excluded from operating profit and pre-tax profit; accrued interest reduces profit and paid interest reduces cash. Institutional repayments use the stored dated schedules, excluding historical one-off repayments. Personal principal remains deferred. The confirmed 16.8% personal loan is serviced monthly; other personal interest accrues from month 1 and, by default, month 9 pays eight forecast months of arrears plus current interest. Historical opening unpaid interest remains a separate liability.

Opening bank cash is allocated once between vendor payments and survival funds. The survival redline is at least five months of salaries plus overhead; the opening allocation is separately editable and capped at bank cash. The configured ₹20 lakh, 15.5% OD can fund only vendors. Only unborrowed realised margin transfers to survival. Existing loan service and OD interest use non-vendor funds; the protected survival floor itself covers salaries and overhead. Cash buckets reconcile to total modeled cash; negative balances are unfunded gaps, not spendable cash.

Uniform daily invoice cohorts are collected 75 calendar days later. Opening dues lack verified ageing, so the recoverable share is spread uniformly across the first 75 days; the unrecovered share stays in receivables. Purchases are paid in-month, and opening suppliers use the entered payment spread. OD interest uses average opening/closing monthly utilisation; intra-month solvency is not guaranteed. The independent term-loan comparison sizes both bucket allocations including its own EMI at 16% reducing over 36 months, with first EMI at month 1 end. This is a horizon bridge and does not guarantee profitability or lender approval.

Saved results contain the cash-bucket ledger, reserve/zero warnings, incremental funding dates, quantified funding actions and OD-versus-loan comparisons. Additional funding is the sum of the segregated buckets' peak shortfalls against their respective floors. A reviewed own-cash allocation path can reduce extra funding without using vendor OD for payroll; it is separate from the main entered allocation. Earlier outlooks remain unchanged. Run `python3 tests/working-capital-model.py` for cash/profit separation, 75-day cohorts, ring-fencing, debt catch-up, EMI and reconciliation checks. The companion backend must be restarted to activate the v2 API for new analyses; stored outlooks can be viewed without recalculation.
