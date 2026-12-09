"use client";
import { useEffect, useState } from "react";
import { getAccountingMargins } from "@/lib/api";
import { fiscalLabel, fiscalYear, type AccountingMarginPeriod } from "@/lib/finance-mis";
const periods = [{ id: "month", label: "Monthly" }, { id: "quarter", label: "Quarterly" }, { id: "year", label: "Annually" }] as const;
const money = (n: string) => Number(n).toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
export default function AccountingMarginByPeriod({ revision }: { revision: unknown }) {
  const [period, setPeriod] = useState<"month" | "quarter" | "year">("quarter");
  const [result, setResult] = useState<{ period: string; rows?: AccountingMarginPeriod[]; error?: string }>();
  useEffect(() => {
    let active = true;
    getAccountingMargins(period).then(data => { if(active) setResult({ period, rows: data.items }); }).catch((e: Error) => { if(active) setResult({ period, error: e.message }); });
    return () => { active = false; };
  }, [period, revision]);
  return <section className="panel"><div className="panel-header"><div><h2>Margin by Period</h2><p className="small muted">Recorded invoice amounts and direct costs for costed deals</p></div></div>
    <div className="view-tabs" role="tablist" aria-label="Accounting margin period">{periods.map((p, index) => <button type="button" key={p.id} id={`accounting-margin-${p.id}`} role="tab" aria-selected={period===p.id} aria-controls="accounting-margin-panel" tabIndex={period===p.id ? 0 : -1} className={`tab-button ${period===p.id ? "active" : ""}`} onClick={() => setPeriod(p.id)} onKeyDown={event => { if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key)) return; event.preventDefault(); const next=event.key==="Home"?0:event.key==="End"?2:(index+(event.key==="ArrowRight"?1:2))%3; setPeriod(periods[next].id); document.getElementById(`accounting-margin-${periods[next].id}`)?.focus(); }}>{p.label}</button>)}</div>
    <div id="accounting-margin-panel" role="tabpanel" aria-labelledby={`accounting-margin-${period}`} tabIndex={0}>
      {!result || result.period !== period ? <p role="status">Loading accounting margins…</p> : result.error ? <p role="alert">{result.error}</p> : <div className="table-wrap"><table><thead><tr>{["Period","Invoice revenue","Costed revenue","Direct costs","Margin","Margin %","Missing costs","Unallocated costs"].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{result.rows?.length ? result.rows.map(row => <tr key={row.period_start}><td>{period === "month" ? new Date(`${row.period_start}T00:00:00Z`).toLocaleDateString("en-IN",{ month:"short", year:"numeric",timeZone:"UTC" }) : `${period === "quarter" ? `Q${Math.floor((Number(row.period_start.slice(5,7))+8)%12/3)+1} · ` : ""}${fiscalLabel(fiscalYear(row.period_start))}`}</td><td>{money(row.revenue)}</td><td>{money(row.costed_revenue)}</td><td>{money(row.costed_direct_cost)}</td><td>{row.deal_count===row.incomplete_deals ? "—" : money(row.margin_amount)}</td><td>{row.margin_pct===null ? "—" : `${row.margin_pct}%`}</td><td>{row.incomplete_deals}</td><td>{money(row.unallocated_cost)}</td></tr>) : <tr><td colSpan={8}>No accounting entries yet.</td></tr>}</tbody></table></div>}
    </div><p className="small muted">Margin uses the same backend API calculation as Accounting. Missing costs and unallocated charges stay separate; bank receipt/payment timing does not change these margins.</p>
  </section>;
}
