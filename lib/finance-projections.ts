export type ProjectionAssumptions = {
  bank_balance: number; monthly_revenue: number; monthly_expenses: number; margin_pct: number;
  monthly_interest: number; monthly_principal: number; debt_outstanding: number;
  receivables: number; payables: number; months: number; revenue_growth_pct: number;
  expense_reduction_pct: number; receivable_recovery_pct: number; collection_months: number;
  payable_months: number; same_month_collection_pct: number; monthly_extra_cash_cost: number;
  cash_reserve: number; fundraise_lead_months: number;
};
export type Projection = {
  rows: { month: number; revenue: number; profit: number; cash_flow: number; closing_cash: number; opening_receivable_collections: number; opening_payable_payments: number; principal: number }[];
  first_profitable_month: number | null; runway_months: number | null; breakeven_revenue: number | null;
  required_margin_pct: number | null; minimum_equity_now: number; cash_reserve: number;
  ending_cash: number; fundraising_start_month: number | null;
};
export type CashBalance = { source: "manual" | "imported" | "scenario_manual"; amount: number; balance_date: string | null; imported_amount: number; saved_at?: string };
export type ProjectionBaseline = {
  cash_balance?: CashBalance;
  as_of: string; period_start: string; period_end: string; assumptions: ProjectionAssumptions; warnings: string[];
  debt_principal: number; known_personal_interest_outstanding: number; total_known_debt: number; source: string;
  accounts: { bank_name: string | null; account_number_masked: string; balance: number | null; balance_date: string | null }[];
};
export type ProjectionAnalysis = {
  cash_balance?: CashBalance;
  baseline: ProjectionBaseline; assumptions: ProjectionAssumptions; projection: Projection;
  ai_status: "ready" | "unavailable"; ai_error?: string;
  ai: { summary: string; measures: { action: string; owner: string; timing: string; impact: string; tradeoff: string }[]; missing_data: string[] } | null;
  alternatives: { name: string; rationale: string; assumptions: ProjectionAssumptions; projection: Projection }[];
};
export type SavedProjectionScenario = {
  id: string; scenario_name: string; created_at: string;
  assumptions: { kind?: string; prompt?: string; parameters?: ProjectionAssumptions; analysis?: ProjectionAnalysis };
};

export const FIRST_SCENARIO_GOAL = "How can MacHanas become profitable as soon as possible? Identify the revenue, overall gross margin and expense levels needed, how much cash runway we have before raising funds, when fundraising should start, and the minimum equity we should raise now. Consider bank balance, monthly expenses, business revenue, customer receivables, supplier dues and loan repayments. Suggest measurable actions and achievable alternative parameter combinations, with explicit assumptions.";

export const assumptionFields: { key: keyof ProjectionAssumptions; label: string; min: number; max: number; step?: number; hint: string }[] = [
  { key: "bank_balance", label: "Total bank balance including available FDs (₹)", min: -1e12, max: 1e12, hint: "Enter the combined operating balance and available sweep FDs; this replaces the statement balance." },
  { key: "monthly_revenue", label: "Monthly business revenue (₹)", min: 0, max: 1e12, hint: "Defaults to average customer receipts over the last 3 completed months." },
  { key: "margin_pct", label: "Overall gross margin (%)", min: -100, max: 100, hint: "Revenue less goods cost, divided by revenue. Defaults to a cash-based proxy." },
  { key: "monthly_expenses", label: "Monthly operating expenses (₹)", min: 0, max: 1e12, hint: "Excludes goods cost, interest and loan principal." },
  { key: "monthly_interest", label: "Monthly interest expense (₹)", min: 0, max: 1e12, hint: "Included in projected profit and cash flow." },
  { key: "monthly_principal", label: "Monthly loan principal repayment (₹)", min: 0, max: 1e12, hint: "Cash outflow only, capped at debt principal outstanding." },
  { key: "receivables", label: "Opening customer outstanding (₹)", min: 0, max: 1e12, hint: "From non-deleted customer orders, excluding draft/cancelled orders. Verify invoiced and collectible amounts." },
  { key: "payables", label: "Opening supplier outstanding (₹)", min: 0, max: 1e12, hint: "From vendor payment register; separate from future goods purchases." },
  { key: "debt_outstanding", label: "Loan principal outstanding (₹)", min: 0, max: 1e12, hint: "Institutional plus personal loan principal; not deducted all at once." },
  { key: "revenue_growth_pct", label: "Monthly revenue growth (%)", min: -100, max: 50, hint: "Compounds from month 2. Treat growth targets as assumptions." },
  { key: "expense_reduction_pct", label: "Operating expense reduction (%)", min: 0, max: 100, hint: "Applied from month 1; excludes interest and goods cost." },
  { key: "same_month_collection_pct", label: "New sales collected in same month (%)", min: 0, max: 100, hint: "Remaining new sales are collected next month; goods costs are paid in-month." },
  { key: "receivable_recovery_pct", label: "Opening outstanding recovered (%)", min: 0, max: 100, hint: "Only this share of opening customer dues is collected." },
  { key: "collection_months", label: "Opening collections spread (months)", min: 1, max: 60, step: 1, hint: "Opening customer collections spread evenly from month 1." },
  { key: "payable_months", label: "Opening supplier payment spread (months)", min: 1, max: 60, step: 1, hint: "All opening supplier dues paid evenly over this period." },
  { key: "monthly_extra_cash_cost", label: "Monthly tax / capex / extra cash cost (₹)", min: 0, max: 1e12, hint: "Additional cash outflow; excluded from pre-tax profit." },
  { key: "months", label: "Funding / projection horizon (months)", min: 1, max: 60, step: 1, hint: "Minimum equity covers the lowest projected cash balance within this horizon." },
  { key: "cash_reserve", label: "Minimum cash reserve (₹)", min: 0, max: 1e12, hint: "Extra cash cushion to maintain throughout the horizon." },
  { key: "fundraise_lead_months", label: "Fundraising lead time (months)", min: 0, max: 24, step: 1, hint: "Start fundraising this many months before projected cash exhaustion." },
];
