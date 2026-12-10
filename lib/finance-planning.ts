import type { ProjectionAnalysis } from "./finance-projections";
export type PlanningValues = {
  monthly_revenue: number; margin_pct: number; revenue_growth_pct: number; monthly_salaries: number;
  monthly_expenses: number; client_payment_days: number; od_limit: number; receivable_recovery_pct: number;
};
export type PlanningKey = keyof PlanningValues;
export type PlanningReview = {
  summary: string; assumptions_to_confirm: string[];
  changes: { key: PlanningKey; value: number; reason: string; kind: "correction" | "target" }[];
  recommended_values: PlanningValues; reviewed_values: PlanningValues; reviewed_at: string; outcome: ProjectionAnalysis;
};
export type PlanningSnapshot = { source_id: string; current: ProjectionAnalysis; values: PlanningValues };
export type PlanningSaved = PlanningSnapshot & { outcome: ProjectionAnalysis; review?: PlanningReview | null; item: import("./finance-projections").SavedProjectionScenario };
export const planningMoney = (n: number) => (n===0?0:n).toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
export const planningDate = (value?: string | null) => value ? new Date(`${value.slice(0,10)}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Date unavailable";
export const samePlanningValues = (a: PlanningValues, b: PlanningValues) => (Object.keys(a) as PlanningKey[]).every(k => Math.abs(a[k]-b[k])<.000001);
export const planningValues = (a: ProjectionAnalysis): PlanningValues => Object.fromEntries(planningFields.map(f => [f.key, a.assumptions[f.key]])) as PlanningValues;
export const planningInputs = (v: PlanningValues) => Object.fromEntries(Object.entries(v).map(([k,n])=>[k,String(n)])) as Record<PlanningKey,string>;
export const planningFields: {key: PlanningKey; label: string; unit: string; min: number; max: number; step: number; sliderMax: number; help: string; advanced?: boolean}[] = [
  {key:"monthly_revenue",label:"Monthly sales",unit:"₹",min:0,max:1e12,step:10000,sliderMax:10000000,help:"Invoices raised. Customer cash arrives later."},
  {key:"margin_pct",label:"Gross margin",unit:"%",min:-100,max:100,step:.1,sliderMax:20,help:"What remains after the cost of goods, before salaries and overhead."},
  {key:"revenue_growth_pct",label:"Sales growth per month",unit:"%",min:-100,max:50,step:.5,sliderMax:10,help:"Starts in month 2. Positive growth needs a booked pipeline."},
  {key:"monthly_salaries",label:"Monthly salaries",unit:"₹",min:0,max:1e12,step:5000,sliderMax:1000000,help:"Payroll only. A lower value reduces the six-month opening earmark and the five-month warning reserve."},
  {key:"monthly_expenses",label:"Monthly operating overhead",unit:"₹",min:0,max:1e12,step:1000,sliderMax:500000,help:"Excludes salaries, goods cost, loan principal and interest."},
  {key:"client_payment_days",label:"Customer collection time",unit:"days",min:0,max:365,step:1,sliderMax:120,help:"New sales only; current dues have their own 30-day collection window. Shorter terms release cash, not profit."},
  {key:"od_limit",label:"Vendor OD available",unit:"₹",min:0,max:1e12,step:100000,sliderMax:10000000,help:"Vendor payments only. Additional capacity needs lender approval.",advanced:true},
  {key:"receivable_recovery_pct",label:"Opening customer dues recovered",unit:"%",min:0,max:100,step:1,sliderMax:100,help:"Defaults to 100% of current outstanding within 30 days, as confirmed. Lower this to test collection shortfalls.",advanced:true},
];
export function parsePlanningInputs(inputs: Record<PlanningKey,string>): { values?: PlanningValues; error?: string } {
  const values={} as PlanningValues;
  for (const field of planningFields) {
    const raw=inputs[field.key],n=Number(raw);
    if (!raw.trim() || !Number.isFinite(n) || n<field.min || n>field.max || (field.key==="client_payment_days" && !Number.isInteger(n))) return {error:`Enter a valid ${field.label.toLowerCase()}.`};
    values[field.key]=n;
  }
  return {values};
}
export function planningTiming(a: ProjectionAnalysis, month: number | null) {
  if (month==null) return `Beyond ${a.assumptions.months} months`;
  if (month===0) return "Now";
  return planningDate(a.projection.rows.find(r=>r.month===month)?.period_start);
}
