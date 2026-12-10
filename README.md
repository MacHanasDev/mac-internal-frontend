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

## Profit & cash planning

Open `/finance/scenarios` from Financial Cockpit → Scenarios & Projections. There are two accessible, keyboard-navigable tabs:

- **Current scenario** reads current backend Accounting/bank/outstanding/debt data and projects business as usual. It shows monthly P&L, bank-cash consumption, survival runway, profitability, funding dates and two separately funded cash buckets.
- **What if** starts from the same values. Six sliders plus numeric inputs control sales, gross margin, monthly growth, salary, overhead and collection days. Vendor OD and opening-dues recovery are under a collapsed assumptions section. Updates debounce 400 ms, call the deterministic backend model and never call AI. Charts compare the what-if with business as usual for the same snapshot. Invalid/stale results cannot be saved or reviewed.

Every new calculation earmarks **six months of salary + overhead** from bank cash at the start, capped at available cash. The warning floor is **five months** of those same costs. The rest of opening bank cash plus opening customer receivables is working-capital resources; receivables become cash only when collected, never on top of opening bank cash. The planner no longer optimizes the opening allocation into extra survival months. The vendor-only OD never funds payroll. Only unborrowed realised margin transfers from collections to survival; existing debt service also consumes the survival bucket, so six months of operating costs is not a guarantee of six calendar months before depletion. Principal is cash-only; interest reduces profit.

The runway chart shows available salary/overhead coverage against a red five-month line, next to the bank-cash chart. Coverage is floored at zero in the chart after depletion; unfunded negative amounts stay in the monthly table. The working-capital headline separates bank cash from expected receivable collections, with OD capacity additional. Extra funding protects each bucket's floor over the 18-month horizon; the first survival warning can be much earlier than aggregate bank-cash exhaustion. The optional 16% reducing/36-month term loan comparison includes its own EMI and replaces the OD, without promising profitability or lender approval.

Current revenue and weighted costed margins use the last three completed Accounting months; bank transactions supply salary and non-payroll overhead. Unclassified debits may still be included in overhead. Baseline growth is zero stabilization, not a continuation of the observed revenue trend. Dated institutional repayments and the personal-loan policy are preserved: the ₹5 lakh 16.8% loan pays ₹7,000/month, other personal principal is deferred, and other known interest accrues with eight-month arrears paid in month 9. VelTech remains a conservative moratorium-anniversary provision pending a confirmed schedule. New-sales collections use 60 days. Current customer outstanding is read live from the same order-ledger query used by the Financial Cockpit statistics card, and 100% is expected within 30 days from the snapshot date, as confirmed by the user. Overdue balances are a subset of the outstanding total, never an extra inflow. The opening collection window stays independent when a what-if changes new-sales days; the recovery percentage can test collection shortfalls. Older saved snapshots retain their original collection assumptions and show a Reset to current notice. Vendor goods are paid in-month unless the underlying model is changed.

**AI review** is explicit. The backend reviews the snapshot, current what-if and historical evidence, separates data-based corrections from conditional improvement targets, and calculates the recommendation's impact. It rejects margins above observed history, unsupported positive growth, unarranged OD expansion and invented corrections. **Apply recommended changes** changes the what-if only; saving persists it. Editing afterwards marks the review stale and requires another review before applying. Bank cash, debt policy and the six-month opening allocation and five-month warning floor are not AI-editable. No OpenAI key reaches the browser.

Named what-ifs save input values, results, review and their original data snapshot. Reopening—including a saved URL—uses the stored outcome without AI or a fresh calculation. Save changes keeps the identity and earlier versions; Save a copy creates a new one. Rename, soft-delete and Undo remain available. Older outlooks are retained; selecting one copies its values into a new six-month what-if using current data, explicitly leaving the original unchanged. Refresh current data leaves a changed/saved what-if's source intact until Reset to current is chosen. The bank total including available FD is edited in Financial Cockpit and replaces, rather than adds to, the imported operating balance.

The companion backend requires `app/services/finance_planning.py` and `app/api/v1/pgvector/finance_planning.py`, registered in the finance router. All endpoints require finance access:

- `POST /api/v1/pgvector/finance/planning/current`: freezes live input data without AI, stored as hidden `planning_source_v3` metadata in the existing scenario table.
- `POST .../calculate`: read-only deterministic preview against that source.
- `POST .../review`: explicit backend AI review, with recalculated validated recommendations; no mutations.
- `POST .../save` and `GET .../saved/{id}`: save/reopen what-ifs with `analysis.planning_version=3` under the existing scenario identity and management APIs.

No schema migration is needed. Restart/redeploy the backend to register the new routes; the user manages local backend startup. The frontend shows an explicit restart message if these routes are not active.

Checks: `node tests/finance-planning.test.mjs`; backend virtualenv Python with `tests/finance-planning-model.py` and `tests/finance-planning-api.py`. The latter verifies real-source save/reload, finance roles, source immutability, deleted-source handling and AI guardrails using a mocked AI response, rolling back every generated database record. No external AI request is made by those checks.

## MIS P&L

Finance → Monthly P&L follows the row structure of the investor model's **MIS FY2526** worksheet (`gid=259290529`). Monthly and Quarterly tabs select one April–March financial year and include an FY total; Annually compares financial years. The report uses the new finance-authorized `/pgvector/finance/mis-pnl` endpoint and combines the existing Accounting summary API with classified bank operating expenses, without the transaction screen's pagination limit. Approved institutional/personal loan interest is included once; principal, funding and internal transfers are excluded. Invoice revenue, costed revenue, direct COGS and gross margin reuse Accounting Margin by Period; bank supplier payments are not deducted again. Missing-cost revenue is excluded from gross margin; unallocated accounting costs are shown separately under operating expenses. Additional expense rows expose bank charges, other expenses and unclassified debits.

This is a management report combining recorded invoice margins with bank operating expenses, whereas the reference worksheet uses GST-based figures. Accounting-only months with no banking data keep their expenses and combined results unavailable. Non-cash depreciation is unavailable from bank records; EBIT/EBT are left unavailable until a depreciation schedule is supplied, and PAT additionally needs confirmed income tax expense. The final bank-basis management result reports EBITDA plus bank interest income less loan interest, before those missing adjustments. Only explicitly classified income tax cash payments appear on the tax row; generic statutory tax payments are not assumed to be corporate income tax. Unimported months show dashes; imported months are not proof of complete statement coverage.

Checks: `node tests/finance-mis.test.mjs`; backend `.venv/bin/python tests/test_finance_mis.py`.

### Accounting margin source

`GET /pgvector/finance/accounting-margin?group_by=month|quarter|year` delegates directly to the existing `/accounting/summary` handler used by MacProc Accounting. The wrapper preserves both finance authorization and Accounting's SUPERADMIN restriction; the internal-app token remains scoped to finance routes. The historical margin table, MIS P&L gross margin and projection defaults all use that source, with no fallback to bank-receipt minus supplier-payment margins. Saved historical scenario results remain dated snapshots; rerun them to use the new baseline. Backend source-reuse/access tests: `PYTHONPATH=. .venv/bin/python tests/test_finance_accounting_margin.py`.

Customer outstanding appears on Financial Cockpit and the shared projections header, including the overdue portion from recorded due dates, open-order count and source date. `finance_customer_outstanding.customer_outstanding` provides one live definition (excluding deleted, draft and cancelled customer orders). Finance dashboard and projection baseline expose the same result. Opening receipts and new-sales receipts are separate in the cash bridge; collections do not increase revenue or gross profit. Timing checks: backend virtualenv Python with `tests/finance-collections-model.py`; cross-screen totals and full recovery are checked by `tests/finance-planning-api.py`.
