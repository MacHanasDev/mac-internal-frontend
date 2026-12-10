import type { ProjectionAnalysis } from "./finance-projections";

export type ProfitabilityValues = {
  monthly_revenue: number; margin_pct: number; revenue_growth_pct: number;
  monthly_salaries: number; monthly_expenses: number; client_payment_days: number;
  survival_initial_months: number; od_limit: number;
};
export type LeverKey = keyof ProfitabilityValues;
export type LeverSummary = {
  first_profitable_month: number | null; first_month_profit: number; final_month_profit: number; total_profit: number;
  extra_funding: number; vendor_funding: number; survival_funding: number; reserve_redline_month: number | null;
  survival_zero_month: number | null; ending_cash: number; peak_od: number; first_funding_month: number | null;
};
export type LeverImpact = {
  key: LeverKey; baseline_value: number; value: number; first_month_profit_change: number;
  final_month_profit_change: number; funding_change: number; first_profitable_month: number | null; reserve_redline_month: number | null;
};
export type LeverEvaluation = {
  values: ProfitabilityValues; baseline_values: ProfitabilityValues; baseline_summary: LeverSummary; summary: LeverSummary;
  impacts: LeverImpact[]; preview: ProjectionAnalysis; goal_met: boolean; source_fingerprint: string;
};
export type ProfitabilityLeverPlan = {
  calibration_version: number;
  historical_evidence: {
    start: string; end: string; recent_start: string; recent_margin_pct: number; six_month_margin_pct: number;
    best_month_margin_pct: number; lowest_month_margin_pct: number; recent_monthly_revenue: number;
    previous_monthly_revenue: number; revenue_change_pct: number | null; observed_compound_growth_pct: number;
    policy: string; allocation_policy: string; break_even_revenue: number | null; break_even_at_best_margin: number | null;
    required_margin_at_current_revenue: number | null; threshold_note: string;
    months: { month: string; revenue: number; margin_amount: number; costed_revenue: number }[];
    cases: { id: string; name: string; values: ProfitabilityValues; summary: LeverSummary }[];
  };
  schema_version: number; source_id: string; source_fingerprint: string; source_as_of: string; source_saved_at: string;
  generated_at: string; saved_at: string; ai_status: "ready"; summary: string;
  suggested_values: ProfitabilityValues; values: ProfitabilityValues; rationale: Record<LeverKey, string>; risks: string[];
  evaluation: LeverEvaluation;
};
export const leverActions: Record<LeverKey, string> = {
  monthly_revenue: "Sales: validate the orders, conversion rate and delivery capacity needed for this invoice target.",
  margin_pct: "Sales and procurement: review costed job margins, pricing and vendor costs; check which customer contracts can support the target.",
  revenue_growth_pct: "Sales: build a monthly booked pipeline and check conversion and execution capacity. Positive growth is a turnaround target, not a continuation of declining historical sales.",
  monthly_salaries: "Operations: review workload, hiring and the staffing budget; confirm service capacity before reducing salary costs.",
  monthly_expenses: "Finance: identify discretionary spending or contract savings while keeping essential operating costs funded.",
  client_payment_days: "Collections: confirm customer terms and payment history before relying on faster receipts; opening-dues ageing remains unverified.",
  survival_initial_months: "Finance: earmark your own bank cash for survival and check the remaining vendor cash and OD headroom. Vendor OD stays out of payroll.",
  od_limit: "Finance: verify sanctioned capacity and borrowing terms before relying on a higher vendor facility. Extra credit does not create operating profit.",
};
export const profitabilityFields: { key: LeverKey; label: string; unit: "money" | "percent" | "days" | "months"; min: number; max: number; step: number; category: string; hint: string }[] = [
  { key: "monthly_revenue", label: "Starting monthly revenue", unit: "money", min: 0, max: 1e12, step: .01, category: "Profitability", hint: "Invoice revenue in month 1. Cash arrives on the client collection schedule." },
  { key: "margin_pct", label: "Gross margin", unit: "percent", min: -100, max: 100, step: .01, category: "Profitability", hint: "Sales margin after direct goods cost, before salaries, overhead and interest." },
  { key: "revenue_growth_pct", label: "Monthly revenue growth", unit: "percent", min: -100, max: 50, step: .01, category: "Profitability + cash", hint: "Compounds from month 2. Faster growth can require more vendor working capital at 75-day collections." },
  { key: "monthly_salaries", label: "Monthly salary cost", unit: "money", min: 0, max: 1e12, step: .01, category: "Profitability", hint: "Effective target payroll cost. Any existing salary reduction is included once." },
  { key: "monthly_expenses", label: "Monthly operating overhead", unit: "money", min: 0, max: 1e12, step: .01, category: "Profitability", hint: "Effective non-payroll overhead. Excludes goods cost, interest and principal." },
  { key: "client_payment_days", label: "Client collection days", unit: "days", min: 0, max: 365, step: 1, category: "Cash timing", hint: "AI defaults preserve your 75-day input. Opening dues still use the unverified uniform collection window." },
  { key: "survival_initial_months", label: "Opening survival allocation", unit: "months", min: 5, max: 60, step: .01, category: "Cash allocation", hint: "Earmarks your own bank cash; the remainder stays in the vendor bucket. The five-month redline remains protected." },
  { key: "od_limit", label: "Vendor-only OD limit", unit: "money", min: 0, max: 1e12, step: .01, category: "Cash capacity", hint: "AI defaults preserve ₹20 lakh. Changing the limit is a what-if assumption, not a lender approval. Interest uses the saved 15.5% rate." },
];

export type LeverInputs = Record<LeverKey, string>;
export const leverInputs = (values: ProfitabilityValues): LeverInputs => Object.fromEntries(profitabilityFields.map(field => [field.key, String(Math.round(values[field.key]*100)/100)])) as LeverInputs;
export function parseLeverInputs(inputs: LeverInputs): { values?: ProfitabilityValues; error?: string } {
  const values = Object.fromEntries(profitabilityFields.map(field => [field.key, Number(inputs[field.key])])) as ProfitabilityValues;
  const invalid = profitabilityFields.find(field => !inputs[field.key]?.trim() || !Number.isFinite(values[field.key]) || values[field.key] < field.min || values[field.key] > field.max || (field.step === 1 && !Number.isInteger(values[field.key])));
  return invalid ? { error: `Enter a valid value for ${invalid.label}.` } : { values };
}
export const sameLeverValues = (a: ProfitabilityValues, b: ProfitabilityValues) => profitabilityFields.every(field => Math.abs(a[field.key]-b[field.key]) < .000001);
