export type AccountingMarginPeriod = {
  period_start: string; deal_count: number; revenue: string; costed_revenue: string;
  costed_direct_cost: string; unallocated_cost: string; incomplete_deals: number;
  margin_amount: string; margin_pct: string | null;
};
export const MIS_TEMPLATE_URL = "https://docs.google.com/spreadsheets/d/1wwJXzsRKK0zU9ssPLaKSiZe7vC3OjV38G3ZG8DnUS78/edit#gid=259290529";
export type MisMonth = {
  bank_data_available?: boolean; accounting?: AccountingMarginPeriod | null; month: string; revenue: number; cogs: number; employee_expenses: number; other_operating_expenses: number;
  bank_charges: number; unclassified_expenses: number; interest_expense: number; interest_income: number;
  fd_interest_income?: number; fd_review_count?: number; fd_review_credits?: number;
  depreciation: number | null; income_tax_paid: number | null; other_tax_payments: number;
  unclassified_inflow: number; excluded_financing: number; pending_debt_payments: number;
  transaction_count: number; needs_review_count: number; first_date: string; last_date: string;
};
export type MisReport = { monthly: MisMonth[]; as_of: string; basis: "bank_cash" | "accounting_margin_bank_expenses"; margin_source?: string; template_url: string };
export type MisFrequency = "monthly" | "quarterly" | "annual";
export type MisPeriod = { id: string; label: string; months: MisMonth[]; expectedMonths: number; total?: boolean };
export const fiscalYear = (month: string) => Number(month.slice(0, 4)) - (Number(month.slice(5, 7)) < 4 ? 1 : 0);
export const fiscalLabel = (year: number) => `FY ${year}-${String(year + 1).slice(-2)}`;
export const fiscalYears = (rows: MisMonth[]) => [...new Set(rows.map(row => fiscalYear(row.month)))].sort((a, b) => b - a);
const calendarMonth = (year: number, index: number) => `${year + Math.floor((index + 3) / 12)}-${String((index + 3) % 12 + 1).padStart(2, "0")}`;
export function misPeriods(rows: MisMonth[], frequency: MisFrequency, year: number): MisPeriod[] {
  if (frequency === "annual") return fiscalYears(rows).reverse().map(fy => ({ id: String(fy), label: fiscalLabel(fy), months: rows.filter(r => fiscalYear(r.month) === fy), expectedMonths: 12 }));
  const periods: MisPeriod[] = Array.from({ length: frequency === "monthly" ? 12 : 4 }, (_, i) => {
    const keys = Array.from({ length: frequency === "monthly" ? 1 : 3 }, (_, j) => calendarMonth(year, frequency === "monthly" ? i : i * 3 + j));
    const label = frequency === "monthly" ? new Date(`${keys[0]}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" }) : `Q${i + 1} · ${["Apr–Jun", "Jul–Sep", "Oct–Dec", "Jan–Mar"][i]}`;
    return { id: keys[0], label, months: rows.filter(r => keys.includes(r.month.slice(0, 7))), expectedMonths: keys.length };
  });
  return [...periods, { id: `total-${year}`, label: `${fiscalLabel(year)} total`, months: rows.filter(r => fiscalYear(r.month) === year), expectedMonths: 12, total: true }];
}
export function misValues(months: MisMonth[]): Record<string, number | null> {
  const sum = (key: keyof MisMonth) => months.reduce((total, m) => total + Number(m[key] ?? 0), 0);
  const accounting = months.flatMap(m => m.accounting ? [m.accounting] : []);
  const accountSum = (key: "revenue" | "costed_revenue" | "costed_direct_cost" | "margin_amount" | "unallocated_cost") => accounting.reduce((total, row) => total + Number(row[key]), 0);
  const revenue = accountSum("revenue"), cogs = accountSum("costed_direct_cost"), gross = accountSum("margin_amount"), costedRevenue = accountSum("costed_revenue");
  const hasMargin = accounting.some(row => row.deal_count > row.incomplete_deals);
  const unallocated = accountSum("unallocated_cost");
  const opex = sum("employee_expenses") + sum("other_operating_expenses") + sum("bank_charges") + sum("unclassified_expenses") + unallocated;
  const hasBank = months.every(m => m.bank_data_available !== false);
  const fdInterest = hasBank && months.every(m => m.fd_interest_income != null) ? sum("fd_interest_income") : null;
  const ebitda = hasMargin && hasBank ? gross - opex : null;
  const depreciation = months.length && months.every(m => m.depreciation !== null) ? sum("depreciation") : null;
  const ebit = depreciation === null || ebitda === null ? null : ebitda - depreciation;
  const ebt = ebit === null ? null : ebit + sum("interest_income") - sum("interest_expense");
  const ratio = (n: number | null) => revenue === 0 || n === null ? null : n / revenue * 100;
  return { revenue: accounting.length ? revenue : null, costed_revenue: accounting.length ? costedRevenue : null, missing_cost_revenue: accounting.length ? revenue - costedRevenue : null, cogs: hasMargin ? cogs : null, gross: hasMargin ? gross : null, gross_margin: costedRevenue === 0 ? null : gross / costedRevenue * 100, unallocated_cost: unallocated, employee: hasBank ? sum("employee_expenses") : null, other_opex: hasBank ? sum("other_operating_expenses") : null, bank_charges: hasBank ? sum("bank_charges") : null, unclassified: hasBank ? sum("unclassified_expenses") : null, opex: hasBank ? opex : null, ebitda, ebitda_margin: ratio(ebitda), depreciation, ebit, ebit_margin: ratio(ebit), interest: hasBank ? sum("interest_expense") : null, interest_income: hasBank ? sum("interest_income") : null, ebt,
    income_tax: months.some(m => m.income_tax_paid !== null) ? sum("income_tax_paid") : null,
    fd_interest: fdInterest, total_revenue: accounting.length && fdInterest !== null ? revenue + fdInterest : null,
    pat: null, net_margin: null, bank_result: ebitda === null ? null : ebitda + sum("interest_income") - sum("interest_expense") };
}
export const MIS_ROWS: { key?: string; label: string; kind?: "section" | "subtotal" | "profit" | "ratio"; note?: string }[] = [
  { label: "REVENUE", kind: "section" },
  { key: "revenue", label: "Goods Sold Revenue (₹)", note: "Invoice revenue from Accounting Margin by Period, including deals awaiting costs." },
  { key: "fd_interest", label: "FD Sweep Interest Earned (₹)", note: "Bank credits reconciled by FD reference. Returned principal and unreconciled credits are excluded." },
  { key: "total_revenue", label: "Total Revenue (Goods Sold + FD Interest)", kind: "subtotal", note: "Includes bank-credited FD interest for this MIS subtotal only. Trading margins still use invoice revenue." },
  { key: "costed_revenue", label: "Costed Revenue (margin base)", note: "Only deals with recorded direct costs contribute to gross margin, matching MacProc Accounting." },
  { key: "missing_cost_revenue", label: "Revenue Awaiting Costs", note: "Excluded from gross profit until costs are supplied; not treated as zero-cost sales." },
  { label: "COST OF GOODS SOLD (COGS)", kind: "section" },
  { key: "cogs", label: "Product Procurement / Direct COGS", note: "Recorded direct costs for costed deals from Accounting Margin by Period. Bank supplier payments are not deducted again." },
  { key: "gross", label: "Gross Profit (₹)" },
  { key: "cogs", label: "Total COGS", kind: "subtotal" },
  { key: "gross", label: "GROSS PROFIT", kind: "profit" },
  { key: "gross_margin", label: "Gross Margin (%)", kind: "ratio" },
  { label: "OPERATING EXPENSES", kind: "section" },
  { key: "employee", label: "Employee Expenses" },
  { key: "other_opex", label: "Other Operating Expenses" },
  { key: "unallocated_cost", label: "Unallocated Accounting Costs", note: "Excluded from Accounting gross margin; deducted separately in this management operating result." },
  { key: "bank_charges", label: "Bank Charges" },
  { key: "unclassified", label: "Unclassified Expenses", note: "Unclassified debits conservatively included; review their classifications." },
  { key: "opex", label: "Total Operating Expenses", kind: "subtotal" },
  { key: "ebitda", label: "EBITDA", kind: "profit" },
  { key: "ebitda_margin", label: "EBITDA Margin (%)", kind: "ratio" },
  { key: "depreciation", label: "Less: Depreciation", note: "Non-cash depreciation requires a depreciation schedule; bank statements do not establish it." },
  { key: "ebit", label: "EBIT (Operating Profit)", kind: "subtotal", note: "Requires depreciation data." },
  { key: "ebit_margin", label: "EBIT Margin (%)", kind: "ratio" },
  { key: "interest_income", label: "Add: Bank Interest Income", note: "Includes the FD interest shown above. Operating profit excludes interest, so it is added here once when calculating profit before tax." },
  { key: "interest", label: "Less: Interest Expense", note: "Approved institutional and personal loan interest allocations; excludes principal and unsplit EMIs." },
  { key: "ebt", label: "EBT (Profit Before Tax)", kind: "subtotal", note: "Requires depreciation data." },
  { key: "income_tax", label: "Less: Income Tax", note: "Shows only explicitly classified income tax cash payments, not an accrued tax expense." },
  { key: "pat", label: "NET PROFIT AFTER TAX (PAT)", kind: "profit", note: "Requires a depreciation schedule and confirmed income tax expense; not inferred from cash payments." },
  { key: "net_margin", label: "Net Profit Margin (%)", kind: "ratio" },
  { label: "BANK-BASIS MANAGEMENT RESULT", kind: "section" },
  { key: "bank_result", label: "Management result before depreciation & income tax", kind: "profit", note: "EBITDA + bank interest income − loan interest expense. Accounting gross profit less bank operating expenses and unallocated accounting costs, while statutory adjustments are missing." },
];
