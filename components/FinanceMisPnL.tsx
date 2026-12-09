"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { getFinanceMis } from "@/lib/api";
import { fiscalLabel, fiscalYears, misPeriods, misValues, MIS_ROWS, MIS_TEMPLATE_URL, type MisFrequency, type MisReport } from "@/lib/finance-mis";
const number = (value: number) => value.toLocaleString("en-IN", { maximumFractionDigits: 0 });
const frequencies = [{ id: "monthly", label: "Monthly" }, { id: "quarterly", label: "Quarterly" }, { id: "annual", label: "Annually" }] as const;

export default function FinanceMisPnL({ revision }: { revision: unknown }) {
  const [report, setReport] = useState<MisReport>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [frequency, setFrequency] = useState<MisFrequency>("monthly");
  const [requestedYear, setRequestedYear] = useState<number>();
  useEffect(() => {
    let active = true;
    getFinanceMis().then(data => { if (active) { setReport(data); setError(""); } }).catch((e: Error) => { if (active) { setReport(undefined); setError(e.message); } }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision, refresh]);
  const years = fiscalYears(report?.monthly || []);
  const year = requestedYear && years.includes(requestedYear) ? requestedYear : years[0];
  const periods = year ? misPeriods(report?.monthly || [], frequency, year) : [];
  const values = periods.map(period => misValues(period.months));
  const scopedMonths = report?.monthly.filter(m => frequency === "annual" || Number(m.month.slice(0,4)) - (Number(m.month.slice(5,7)) < 4 ? 1 : 0) === year) || [];
  const total = (key: "needs_review_count" | "unclassified_inflow" | "other_tax_payments" | "pending_debt_payments") => scopedMonths.reduce((sum, m) => sum + m[key], 0);
  const fdReviewCount = scopedMonths.reduce((sum, month) => sum + (month.fd_review_count ?? 0), 0);
  const fdReviewCredits = scopedMonths.reduce((sum, month) => sum + (month.fd_review_credits ?? 0), 0);
  return <>
    <div className="panel-header"><div><h2>MIS Profit &amp; Loss</h2><p className="muted">Accounting margins + bank expenses · INR · April–March financial year</p></div><a className="small" href={MIS_TEMPLATE_URL} target="_blank" rel="noreferrer">MIS FY2526 template ↗</a></div>
    <div className="mis-toolbar">
      <div className="view-tabs" role="tablist" aria-label="P&L reporting period">
        {frequencies.map((tab, i) => <button key={tab.id} id={`mis-tab-${tab.id}`} type="button" role="tab" className={`tab-button ${frequency === tab.id ? "active" : ""}`} aria-selected={frequency === tab.id} aria-controls="mis-report-panel" tabIndex={frequency === tab.id ? 0 : -1} onClick={() => setFrequency(tab.id)} onKeyDown={event => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          const index = event.key === "Home" ? 0 : event.key === "End" ? 2 : (i + (event.key === "ArrowRight" ? 1 : 2)) % 3;
          setFrequency(frequencies[index].id); document.getElementById(`mis-tab-${frequencies[index].id}`)?.focus();
        }}>{tab.label}</button>)}
      </div>
      {frequency !== "annual" && years.length > 0 && <label className="small">Financial year <select aria-label="P&L financial year" value={year} onChange={e => setRequestedYear(Number(e.target.value))}>{years.map(fy => <option key={fy} value={fy}>{fiscalLabel(fy)}</option>)}</select></label>}
      <button className="btn secondary" type="button" disabled={loading} onClick={() => { setLoading(true); setRefresh(n => n + 1); }}><RefreshCw size={14} /> Refresh P&amp;L</button>
    </div>
    {loading && <p role="status">Loading MIS actuals…</p>}
    {error && <p role="alert" className="banner error">{error}</p>}
    {report && <div role="tabpanel" id="mis-report-panel" aria-labelledby={`mis-tab-${frequency}`} tabIndex={0}>
      <p className="small muted">As of {report.as_of}. Template structure follows the investor model. Revenue, direct costs and gross margin come from MacProc Accounting’s Margin by Period API. Operating expenses come from bank transactions. Deals awaiting costs are excluded from gross profit. — means no imported activity or unavailable data, not zero. Periods may have incomplete statement coverage.</p>
      {scopedMonths.some(m => m.bank_data_available === false) && <p role="status" className="small muted">Some accounting months have no imported banking activity. Their operating expenses and combined management result remain unavailable.</p>}
      {fdReviewCount > 0 && <p className="small muted">FD review: {fdReviewCount} unreconciled {fdReviewCount === 1 ? "credit" : "credits"} (₹{number(fdReviewCredits)}) excluded from interest income.</p>}
      {periods.length > 0 ? <div className="table-wrap mis-table-wrap"><table className="mis-table"><caption className="sr-only">{frequency} MIS profit and loss in INR</caption><thead><tr><th scope="col">Particular</th>{periods.map(period => <th key={period.id} scope="col" className={period.total ? "mis-total-column" : ""}>{period.label}<span className="mis-coverage">{period.months.length}/{period.expectedMonths} months with data</span></th>)}</tr></thead><tbody>
        {MIS_ROWS.map((row, i) => row.kind === "section" ? <tr key={i} className="mis-section"><th scope="row" colSpan={periods.length + 1}>{row.label}</th></tr> : <tr key={i} className={`mis-${row.kind || "detail"}`}><th scope="row" title={row.note}>{row.label}{row.note && <span className="mis-info" aria-label={row.note}> ⓘ</span>}</th>{periods.map((period, index) => {
          const value = period.months.length && row.key ? values[index][row.key] : null;
          return <td key={period.id} className={`${period.total ? "mis-total-column" : ""} ${value !== null && value < 0 ? "mis-negative" : ""}`} title={value === null ? period.months.length ? row.note || "Required accounting adjustments unavailable." : "No imported bank activity in this period." : undefined}>{value === null ? "—" : row.kind === "ratio" ? `${value.toFixed(2)}%` : value < 0 ? `(${number(-value)})` : number(value)}</td>;
        })}</tr>)}
      </tbody></table></div> : <p>No bank statement data available for this report.</p>}
      <div className="mis-notes"><p><strong>Accounting adjustments:</strong> Depreciation is unavailable from banking data. EBIT and EBT remain blank until it is supplied; PAT also requires confirmed income tax expense. The final management-result row combines accounting gross profit and bank operating expenses before depreciation and income tax. Income tax payments shown above are cash payments only.</p><p><strong>Period totals:</strong> Quarterly and annual amounts sum the underlying months. Gross margins divide total accounting margin by total costed revenue; other margins use total invoice revenue; monthly percentages are never averaged. Months without imported activity are not treated as confirmed zero months.</p></div>
      <p className="small muted">Accounting coverage: {scopedMonths.reduce((n,m) => n + (m.accounting?.incomplete_deals || 0),0)} deals missing costs; unallocated direct costs ₹{number(scopedMonths.reduce((n,m) => n + Number(m.accounting?.unallocated_cost || 0),0))}. Unallocated costs are deducted separately in operating expenses, not in gross margin.</p>
      <details className="projection-details"><summary>Classification and excluded cash movements</summary><ul><li>{number(total("needs_review_count"))} transactions need classification review; unclassified debits are included separately in operating expenses.</li><li>Unclassified credits: ₹{number(total("unclassified_inflow"))}, excluded from revenue.</li><li>Other statutory/tax payments: ₹{number(total("other_tax_payments"))}, excluded from income tax unless explicitly classified as income tax.</li><li>Pending loan matches or unsplit EMIs: ₹{number(total("pending_debt_payments"))}, excluded from expenses until interest is confirmed.</li><li>Loan principal, loan receipts, investor funding and internal transfers are excluded from trading profit. Approved personal and institutional interest allocations are included once.</li></ul></details>
    </div>}
  </>;
}
