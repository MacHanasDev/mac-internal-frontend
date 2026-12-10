export type HistoricalWindow = { start: string; end: string; months: number; accounting_months: number; bank_months: number; monthly_revenue: number | null; margin_pct: number | null; monthly_expenses: number | null; monthly_interest: number | null; monthly_principal: number | null; median_monthly_principal: number | null };
export type ProjectionHistory = { monthly: { month: string; revenue: number | null; margin_pct: number | null; expenses: number | null; interest: number | null; principal: number | null }[]; recent_three: HistoricalWindow; previous_three: HistoricalWindow; last_six: HistoricalWindow; revenue_average_change_pct: number | null; expense_average_change_pct: number | null; margin_change_points: number | null; six_month_compound_growth_pct: number | null; baseline_policy: string; debt_policy: string; unverified_cash_timing: string[] };
export type ProjectionAssumptions = {
  opening_collection_days?: number; opening_collection_start?: string;
  model_version: number; monthly_salaries: number; salary_reduction_pct: number;
  client_payment_days: number; personal_defer_months: number; personal_catchup: number;
  survival_reserve_months: number; survival_initial_months: number; od_limit: number; od_annual_rate: number;
  term_annual_rate: number; term_months: number;
  bank_balance: number; monthly_revenue: number; monthly_expenses: number; margin_pct: number;
  monthly_interest: number; monthly_principal: number; debt_outstanding: number;
  receivables: number; payables: number; months: number; revenue_growth_pct: number;
  expense_reduction_pct: number; receivable_recovery_pct: number; collection_months: number;
  payable_months: number; same_month_collection_pct: number; monthly_extra_cash_cost: number;
  cash_reserve: number; fundraise_lead_months: number;
};
export type DatedDebtSchedule = {
  personal_defer_months?: number; personal_catchup?: boolean; other_personal_interest_monthly?: number; opening_personal_interest_unpaid?: number;
  start_date: string; end_date: string; complete: boolean; personal_interest_monthly: number; personal_annual_rate: number;
  other_personal_principal_excluded: number; total_scheduled_cash: number; warnings: string[]; excluded_one_time_repayment: string;
  veltech_received: string; veltech_moratorium_end: string; veltech_policy: string; veltech_repayment_confirmed: boolean; cash_treatment: string;
  periods: { month: number; period_start: string; period_end: string; principal: number; interest_cash: number; interest_expense: number; cash_payment: number; payments: { lender: string; due_date: string; principal: number; interest: number; cash: number; source: string; illustrative: boolean }[] }[];
};
export type Projection = {
  buckets?: BucketSummary;
  term_loan?: TermLoan;
  rows: { gross_profit?: number; operating_profit?: number; salary?: number; operating_expenses?: number;
    vendor_cash?: number; survival_cash?: number; survival_coverage_months?: number | null; survival_reserve?: number; redline?: boolean; survival_zero?: boolean;
    realised_margin_transfer?: number; od_draw?: number; od_repaid?: number; od_balance?: number; od_available?: number; od_interest?: number; vendor_liquidity?: number;
    receivables?: number; payables?: number; operating_working_capital?: number; unpaid_interest?: number; term_balance?: number; term_interest?: number;
    new_sales_collections?: number; vendor_payments?: number; period_start?: string | null; period_end?: string | null; interest_paid?: number; interest_expense?: number; month: number; revenue: number; profit: number; cash_flow: number; closing_cash: number; opening_receivable_collections: number; opening_payable_payments: number; principal: number }[];
  first_profitable_month: number | null; runway_months: number | null; breakeven_revenue: number | null;
  required_margin_pct: number | null; minimum_equity_now: number; cash_reserve: number;
  ending_cash: number; fundraising_start_month: number | null;
};
export type TermLoan = { amount: number; vendor_allocation: number; survival_allocation: number; annual_rate: number; months: number; emi: number; ending_balance: number };
export type BucketSummary = {
  initial_vendor: number; initial_survival: number; reserve: number; monthly_survival_cost: number; initial_reserve_from_bank: number;
  first_redline_month: number | null; first_zero_month: number | null; first_vendor_gap_month: number | null;
  vendor_funding_gap: number; survival_funding_gap: number; additional_funding: number; minimum_vendor_cash: number; minimum_survival_cash: number;
  peak_od_draw: number; ending_vendor_cash: number; ending_survival_cash: number; ending_od: number; ending_od_available: number; first_funding_month: number | null;
  funding_events: { month: number; date: string; vendor: number; survival: number; total: number }[];
};
export type FinancingComparison = { unfinanced: Projection; od: Projection; term_loan: Projection | null; term_loan_solved: boolean; term_note: string };
export type CashBalance = { source: "manual" | "imported" | "scenario_manual"; amount: number; balance_date: string | null; imported_amount: number; saved_at?: string };
export type ProjectionBaseline = {
  customer_outstanding?: import("./api").CustomerOutstanding;
  model_version?: number; expense_split?: { salaries: number; operating: number; total: number }; debt_schedule?: DatedDebtSchedule;
  historical_trends?: ProjectionHistory;
  cash_balance?: CashBalance;
  accounting_margin?: { available: boolean; endpoint: string; period_start: string; period_end: string; margin_pct: number | null; costed_revenue: number; margin_amount: number; incomplete_deals: number; unallocated_cost: number };
  as_of: string; period_start: string; period_end: string; assumptions: ProjectionAssumptions; warnings: string[];
  debt_principal: number; known_personal_interest_outstanding: number; total_known_debt: number; source: string;
  accounts: { bank_name: string | null; account_number_masked: string; balance: number | null; balance_date: string | null }[];
};
export type ProjectionAnalysis = {
  collection_policy?: { version: number; opening_days: number; opening_start: string; opening_expected_by: string; opening_outstanding: number; expected_opening_receipts: number; new_sales_days: number };
  planning_version?: number; bucket_policy_version?: number;
  model_version?: number; financing_comparison?: FinancingComparison; policies?: string[]; calculated_measures?: { action: string; owner: string; timing: string; impact: string; tradeoff: string }[];
  debt_schedule?: DatedDebtSchedule;
  runway_extension?: { months: number; runway_months: number | null; fundraising_start_month: number | null; note: string };
  historical_sensitivities?: { name: string; note: string; assumptions: ProjectionAssumptions; projection: Projection }[];
  recommendation_validation?: string;
  cash_balance?: CashBalance;
  baseline: ProjectionBaseline; assumptions: ProjectionAssumptions; projection: Projection;
  ai_status: "ready" | "unavailable"; ai_error?: string;
  ai: { summary: string; measures: { action: string; owner: string; timing: string; impact: string; tradeoff: string }[]; missing_data: string[] } | null;
  alternatives: { name: string; rationale: string; assumptions: ProjectionAssumptions; projection: Projection; financing_summary?: { term_loan: TermLoan | null; term_profitable_month: number | null; term_note: string } }[];
};
export type SavedProjectionScenario = {
  id: string; scenario_name: string; created_at: string;
  assumptions: { kind?: string; scenario_key?: string; deleted_at?: string | null; prompt?: string; parameters?: ProjectionAssumptions; analysis?: ProjectionAnalysis; profitability_levers?: import("./profitability-levers").ProfitabilityLeverPlan };
};

// Older saved runs predate stable keys; preserve their name-based identity on rerun.
export const projectionScenarioKey = (scenario: SavedProjectionScenario) => scenario.assumptions.scenario_key || `legacy:${scenario.scenario_name.trim().replace(/\s+/g, " ").toLowerCase()}`;
export function latestProjectionOutlooks(scenarios: SavedProjectionScenario[]) {
  const latest = new Map<string, SavedProjectionScenario>();
  for (const scenario of [...scenarios].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id.localeCompare(a.id))) {
    if (scenario.assumptions.kind !== "ai_projection_v1" || scenario.assumptions.deleted_at || !scenario.assumptions.analysis) continue;
    const key = projectionScenarioKey(scenario);
    if (!latest.has(key)) latest.set(key, scenario);
  }
  return [...latest.values()];
}

export const FIRST_SCENARIO_GOAL = "How can MacHanas become profitable as soon as possible? Identify the revenue, overall gross margin and expense levels needed, how much cash runway we have before raising funds, when fundraising should start, and the minimum equity we should raise now. Consider bank balance, monthly expenses, business revenue, customer receivables, supplier dues and loan repayments. Suggest measurable actions and achievable alternative parameter combinations, with explicit assumptions.";

export const assumptionFields: { key: keyof ProjectionAssumptions; label: string; min: number; max: number; step?: number; hint: string }[] = [
  { key: "bank_balance", label: "Total bank balance including available FDs (₹)", min: -1e12, max: 1e12, hint: "Enter the combined operating balance and available sweep FDs; this replaces the statement balance." },
  { key: "monthly_revenue", label: "Monthly business revenue (₹)", min: 0, max: 1e12, hint: "Defaults to average Accounting invoice revenue over the last 3 completed months." },
  { key: "margin_pct", label: "Overall gross margin (%)", min: -1e12, max: 100, hint: "Defaults to Accounting margin divided by costed revenue across the last 3 completed months; excludes deals with missing costs." },
  { key: "monthly_expenses", label: "Monthly operating expenses excluding salaries (₹)", min: 0, max: 1e12, hint: "Non-payroll operating costs only. Salary is entered separately. Excludes goods cost, interest and loan principal." },
  { key: "monthly_salaries", label: "Monthly salary expenses (₹)", min: 0, max: 1e12, hint: "Bank-recorded payroll average. Kept separate from non-payroll operating costs." },
  { key: "receivables", label: "Opening customer outstanding (₹)", min: 0, max: 1e12, hint: "From non-deleted customer orders, excluding draft/cancelled orders. Verify invoiced and collectible amounts." },
  { key: "payables", label: "Opening supplier outstanding (₹)", min: 0, max: 1e12, hint: "From vendor payment register; separate from future goods purchases." },
  { key: "debt_outstanding", label: "Loan principal outstanding (₹)", min: 0, max: 1e12, hint: "Institutional plus personal loan principal; not deducted all at once." },
  { key: "revenue_growth_pct", label: "Monthly revenue growth (%)", min: -100, max: 50, hint: "Compounds from month 2. Treat growth targets as assumptions." },
  { key: "expense_reduction_pct", label: "Operating expense reduction (%)", min: 0, max: 100, hint: "Applies only to non-payroll overhead from month 1. Salary cuts have a separate field." },
  { key: "client_payment_days", label: "Client repayment days", min: 0, max: 365, step: 1, hint: "New invoices are collected this many calendar days after issue. Opening recoverable dues use a uniform remaining collection window of this length; invoice ageing is unconfirmed." },
  { key: "receivable_recovery_pct", label: "Opening outstanding recovered (%)", min: 0, max: 100, hint: "Only this share of opening customer dues is collected." },
  { key: "payable_months", label: "Opening supplier payment spread (months)", min: 1, max: 60, step: 1, hint: "All opening supplier dues paid evenly over this period." },
  { key: "monthly_extra_cash_cost", label: "Monthly tax / capex / extra cash cost (₹)", min: 0, max: 1e12, hint: "Additional cash outflow; excluded from pre-tax profit." },
  { key: "months", label: "Funding / projection horizon (months)", min: 1, max: 60, step: 1, hint: "Funding and loan sizing protect the two cash buckets over this horizon. A profitable month is not a guarantee of continuing cash solvency." },
  { key: "salary_reduction_pct", label: "Salary expense reduction (%)", min: 0, max: 100, hint: "Separate salary reduction target, applied from month 1. Not assumed to be immediately achievable." },
  { key: "survival_reserve_months", label: "Survival reserve redline (months)", min: 5, max: 60, hint: "At least five months of salary plus operating costs. Falling below this coverage triggers the red warning." },
  { key: "survival_initial_months", label: "Opening survival-bucket allocation (months)", min: 5, max: 60, hint: "Earmark this many months of salary/overheads from bank cash, capped at available cash. The remaining bank cash funds vendors; this is not extra money." },
  { key: "od_limit", label: "Vendor-only OD limit (₹)", min: 0, max: 1e12, hint: "Vendor-payment capacity only; cannot fund the survival bucket. Model capacity is not lender approval." },
  { key: "od_annual_rate", label: "OD annual interest (%)", min: 0, max: 100, hint: "Charged on average monthly opening/closing utilisation; paid from non-vendor cash and reduces profit." },
  { key: "term_annual_rate", label: "Alternative loan reducing annual rate (%)", min: 0, max: 100, hint: "The alternative loan is sized with its own interest and principal payments. Borrowing is not revenue or profit." },
  { key: "term_months", label: "Alternative loan tenure (months)", min: 1, max: 120, step: 1, hint: "Fixed reducing-balance EMI. Sized for both buckets over the selected projection horizon; first EMI at end of month 1." },
  { key: "personal_defer_months", label: "Other personal-loan payment deferral (months)", min: 0, max: 60, step: 1, hint: "Interest accrues from month 1; regular payments start the following month. The 16.8% loan is paid monthly throughout." },
  { key: "personal_catchup", label: "Pay deferred interest arrears at restart (1 = yes)", min: 0, max: 1, step: 1, hint: "With eight months deferral, month 9 pays eight forecast months of arrears plus current interest. Opening historical arrears remain separate." },
  { key: "fundraise_lead_months", label: "Fundraising lead time (months)", min: 0, max: 24, step: 1, hint: "Start fundraising this many months before projected cash exhaustion." },
];

export function projectionInputs(a: ProjectionAssumptions, baseline?: ProjectionBaseline): ProjectionAssumptions {
  const total = a.monthly_expenses;
  const split = baseline?.expense_split;
  const salary = a.model_version === 2 ? a.monthly_salaries : total * (split?.total ? split.salaries / split.total : 0);
  return { ...a, model_version: 2, monthly_salaries: salary || 0, monthly_expenses: a.model_version === 2 ? total : total - salary,
    salary_reduction_pct: a.salary_reduction_pct ?? (a.model_version === 2 ? 0 : a.expense_reduction_pct), client_payment_days: a.client_payment_days ?? 75,
    survival_reserve_months: a.survival_reserve_months ?? 5, survival_initial_months: a.survival_initial_months ?? 5,
    od_limit: a.od_limit ?? 2000000, od_annual_rate: a.od_annual_rate ?? 15.5, term_annual_rate: a.term_annual_rate ?? 16, term_months: a.term_months ?? 36,
    personal_defer_months: a.personal_defer_months ?? 8, personal_catchup: a.personal_catchup ?? 1 };
}
