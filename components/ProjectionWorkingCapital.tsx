"use client";
import { useId, useState } from "react";
import type { ProjectionAnalysis } from "@/lib/finance-projections";

const money = (n: number | undefined) => n === undefined ? "—" : n.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const month = (n: number | null | undefined) => n == null ? "Not within horizon" : n === 0 ? "Now" : `Month ${n}`;
const tabs = [{ id: "buckets", label: "Cash buckets" }, { id: "financing", label: "OD vs loan" }, { id: "funding", label: "Funding amounts & timing" }] as const;

function SurvivalCoverageChart({ analysis: a }: { analysis: ProjectionAnalysis }) {
  const b = a.projection.buckets;
  if (!b?.monthly_survival_cost) return null;
  const values = [b.initial_survival / b.monthly_survival_cost, ...a.projection.rows.map(row => row.survival_coverage_months || 0)];
  const floor = a.assumptions.survival_reserve_months;
  const min = Math.min(0,...values), max = Math.max(floor,...values)+1;
  const x = (index: number) => 64+index/Math.max(1,values.length-1)*780;
  const y = (value: number) => 215-(value-min)/(max-min)*185;
  return <figure className="projection-coverage-chart"><figcaption>Salary &amp; operating-cost coverage — redline at {floor} months</figcaption>
    <svg viewBox="0 0 900 255" role="img" aria-label={`Survival fund coverage. Reserve redline ${floor} months; first breach ${month(b.first_redline_month)}, zero ${month(b.first_zero_month)}.`}>
      <title>Survival fund coverage and protected reserve</title><desc>Monthly closing survival funds divided by monthly salary and overhead costs. Values below zero are unfunded. The dashed red line is the minimum reserve.</desc>
      <rect x="64" y={y(0)} width="780" height={Math.max(0,215-y(0))} fill="#fff0ee" />
      {[min,0,max].filter((value,index,array) => array.indexOf(value)===index).map(value => <g key={value}><line x1="64" x2="844" y1={y(value)} y2={y(value)} stroke="#d0d5dd" /><text x="54" y={y(value)+4} textAnchor="end" fill="#667085" fontSize="12">{value.toFixed(1)}</text></g>)}
      <line x1="64" x2="844" y1={y(floor)} y2={y(floor)} stroke="#b42318" strokeWidth="2" strokeDasharray="7 4" />
      <text x="70" y={y(floor)-7} fill="#b42318" fontSize="13">{floor}-month survival redline</text>
      <polyline points={values.map((value,index) => `${x(index)},${y(value)}`).join(" ")} fill="none" stroke="#175cd3" strokeWidth="3" />
      {values.map((value,index) => <circle key={index} cx={x(index)} cy={y(value)} r="3" fill={value < floor ? "#b42318" : "#175cd3"}><title>Month {index}: {value.toFixed(1)} months of coverage</title></circle>)}
      {values.map((_,index) => index % 3 === 0 || index === values.length-1 ? <text key={index} x={x(index)} y="238" textAnchor="middle" fill="#667085" fontSize="12">M{index}</text> : null)}
    </svg>
  </figure>;
}

export default function ProjectionWorkingCapital({ analysis: root }: { analysis: ProjectionAnalysis }) {
  const scope = useId();
  const [tab, setTab] = useState<(typeof tabs)[number]["id"]>("buckets");
  const [pathIndex, setPathIndex] = useState(-1);
  const effectivePathIndex = (pathIndex === -3 && !root.financing_comparison?.term_loan) || (pathIndex >= 0 && !root.alternatives[pathIndex]?.projection.buckets) ? -1 : pathIndex;
  const selected = effectivePathIndex < 0 ? undefined : root.alternatives[effectivePathIndex];
  const creditProjection = effectivePathIndex === -2 ? root.financing_comparison?.unfinanced : effectivePathIndex === -3 ? root.financing_comparison?.term_loan : undefined;
  const creditName = effectivePathIndex === -2 ? "No new credit" : "Sized reducing-balance loan";
  const a = selected ? { ...root, assumptions: selected.assumptions, projection: selected.projection, financing_comparison: undefined, calculated_measures: undefined }
    : creditProjection ? { ...root, assumptions: { ...root.assumptions, od_limit: 0 }, projection: creditProjection, financing_comparison: undefined, calculated_measures: undefined } : root;
  const c = a.financing_comparison, b = a.projection.buckets;
  if (!b) return null;
  const visibleTabs = c ? tabs : tabs.filter(item => item.id !== "financing");
  const cases = c ? [["No new credit", c.unfinanced], [`Vendor OD ${money(a.assumptions.od_limit)} at ${a.assumptions.od_annual_rate}%`, c.od], [`Sized loan, ${a.assumptions.term_months} months at ${a.assumptions.term_annual_rate}% reducing`, c.term_loan]] as const : [];
  return <section className="panel projection-working-capital">
    <h2>Working capital &amp; survival funds</h2>
    <label className="projection-path-selector">Saved cash outcome<select aria-label="Saved cash outcome" value={effectivePathIndex} onChange={event => { setPathIndex(Number(event.target.value)); setTab("buckets"); }}><option value={-1}>Main saved scenario — vendor OD</option>{root.financing_comparison && <><option value={-2}>No new credit</option><option value={-3} disabled={!root.financing_comparison.term_loan}>Sized reducing-balance loan</option></>}{root.alternatives.map((path,index) => path.projection.buckets ? <option key={index} value={index}>{path.name}</option> : null)}</select></label>
    <p className="small muted">{selected ? `Showing stored cash statistics and funding dates for “${selected.name}”.` : creditProjection ? `Showing the stored “${creditName}” cash plan.` : "Showing the main saved scenario’s cash statistics and funding dates."} No recalculation is needed.</p>
    {creditProjection?.term_loan && creditProjection.term_loan.amount > 0 && <p>New loan {money(creditProjection.term_loan.amount)} · EMI {money(creditProjection.term_loan.emi)} · First profitable month: {month(creditProjection.first_profitable_month)}. Opening bucket funds below include the new loan allocation.</p>}
    {selected && <p><strong>Selected path’s first profitable month with vendor OD:</strong> {month(selected.projection.first_profitable_month)}. Targets assume the entered cost and margin changes from month 1.</p>}
    {selected?.financing_summary?.term_loan && <p className="small muted">Alternative loan for this path: {money(selected.financing_summary.term_loan.amount)} at {selected.financing_summary.term_loan.annual_rate}% reducing over {selected.financing_summary.term_loan.months} months; EMI {money(selected.financing_summary.term_loan.emi)}. First profit after loan interest: {month(selected.financing_summary.term_profitable_month)}.</p>}
    <p className="muted">{a.assumptions.client_payment_days}-day client collections · OD restricted to vendors · Salary/overhead reserve redline: {a.assumptions.survival_reserve_months} months.</p>
    <div className="metrics-grid">
      <article className="metric-card"><div className="metric-label">Opening vendor cash</div><div className="metric-value">{money(b.initial_vendor)}</div><p className="small muted">Plus {money(a.assumptions.od_limit)} vendor-only OD capacity.</p></article>
      <article className="metric-card"><div className="metric-label">Opening survival funds</div><div className="metric-value">{money(b.initial_survival)}</div><p className="small muted">{creditProjection?.term_loan && creditProjection.term_loan.amount > 0 ? "Bank allocation plus the new loan’s survival allocation." : "Earmarked from the same bank balance, never added twice."}</p></article>
      <article className="metric-card projection-reserve-card"><div className="metric-label">Protected salary + overhead reserve</div><div className="metric-value">{money(b.reserve)}</div><p className="small muted">{money(b.monthly_survival_cost)} per month × {a.assumptions.survival_reserve_months}. Redline: {month(b.first_redline_month)}; zero: {month(b.first_zero_month)}.</p></article>
      <article className="metric-card"><div className="metric-label">Extra funding beyond vendor OD</div><div className="metric-value">{money(b.additional_funding)}</div><p className="small muted">Vendors {money(b.vendor_funding_gap)} · Survival {money(b.survival_funding_gap)}. First needed: {month(b.first_funding_month)}.</p></article>
    </div>
    <p className="small muted">Negative buckets are unfunded shortfalls. Vendor OD does not cover a survival shortfall. Existing debt service and borrowing interest are paid from non-vendor funds; principal is excluded from all profit calculations.</p>
    <div className="view-tabs" role="tablist" aria-label="Working capital views">
      {visibleTabs.map((item,index) => <button key={item.id} type="button" role="tab" className={`tab-button ${tab === item.id ? "active" : ""}`} id={`${scope}-tab-${item.id}`} aria-selected={tab === item.id} aria-controls={`${scope}-panel-${item.id}`} tabIndex={tab === item.id ? 0 : -1} onClick={() => setTab(item.id)} onKeyDown={event => {
        if (!["ArrowLeft","ArrowRight","Home","End"].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === "Home" ? 0 : event.key === "End" ? visibleTabs.length-1 : (index + (event.key === "ArrowRight" ? 1 : -1) + visibleTabs.length)%visibleTabs.length;
        setTab(visibleTabs[next].id); document.getElementById(`${scope}-tab-${visibleTabs[next].id}`)?.focus();
      }}>{item.label}</button>)}
    </div>
    <div role="tabpanel" id={`${scope}-panel-buckets`} aria-labelledby={`${scope}-tab-buckets`} hidden={tab !== "buckets"} tabIndex={0}>
      <SurvivalCoverageChart analysis={a} />
      <div className="table-wrap"><table><thead><tr><th>Period</th><th>Customer cash collected</th><th>Vendor payments</th><th>Vendor cash</th><th>OD used</th><th>OD remaining</th><th>Vendor availability incl. OD</th><th>Realised margin to survival</th><th>Survival funds</th><th>Coverage / redline</th><th>Receivables tied up</th><th>Unpaid interest liability</th></tr></thead><tbody>{a.projection.rows.map(row => <tr key={row.month} className={row.survival_zero ? "projection-critical-row" : row.redline ? "projection-redline-row" : undefined}>
        <td><strong>Month {row.month}</strong><div className="small muted">{row.period_start} to {row.period_end}</div></td><td>{money((row.new_sales_collections || 0)+row.opening_receivable_collections)}</td><td>{money(row.vendor_payments)}</td><td>{money(row.vendor_cash)}</td><td>{money(row.od_balance)}</td><td>{money(row.od_available)}</td><td>{money(row.vendor_liquidity)}</td><td>{money(row.realised_margin_transfer)}</td><td>{money(row.survival_cash)}</td><td><strong>{row.survival_coverage_months == null ? "No operating costs" : `${row.survival_coverage_months.toFixed(1)} months`}</strong><div>{row.survival_zero ? "CRITICAL: zero / unfunded" : row.redline ? `REDLINE: below ${a.assumptions.survival_reserve_months} months` : "Reserve protected"}</div></td><td>{money(row.receivables)}</td><td>{money(row.unpaid_interest)}</td>
      </tr>)}</tbody></table></div>
    </div>
    {c && <div role="tabpanel" id={`${scope}-panel-financing`} aria-labelledby={`${scope}-tab-financing`} hidden={tab !== "financing"} tabIndex={0}>
      <p>{c.term_note}</p><div className="table-wrap"><table><thead><tr><th>Funding case</th><th>Loan amount / EMI</th><th>Additional vendor funds</th><th>Additional survival funds</th><th>Survival redline</th><th>Survival zero</th><th>Profitable month</th><th>Closing cash / debt</th></tr></thead><tbody>{cases.map(([name,p]) => <tr key={name}><td><strong>{name}</strong></td>{p ? <><td>{money(p.term_loan?.amount)}<div className="small muted">EMI {money(p.term_loan?.emi)}</div>{p.term_loan && p.term_loan.amount > 0 && <div className="small muted">Vendor allocation {money(p.term_loan.vendor_allocation)}; survival allocation {money(p.term_loan.survival_allocation)}</div>}</td><td>{money(p.buckets?.vendor_funding_gap)}</td><td>{money(p.buckets?.survival_funding_gap)}</td><td>{month(p.buckets?.first_redline_month)}</td><td>{month(p.buckets?.first_zero_month)}</td><td>{month(p.first_profitable_month)}{p.term_loan && p.term_loan.amount > 0 && p.first_profitable_month === null && <p className="projection-negative small">Horizon bridge only; does not achieve profitability.</p>}</td><td>{money(p.ending_cash)}<div className="small muted">New loan balance {money(p.term_loan?.ending_balance)}; OD {money(p.buckets?.ending_od)}</div></td></> : <td colSpan={7}>No finite bridge found within model bounds.</td>}</tr>)}</tbody></table></div>
    </div>}
    <div role="tabpanel" id={`${scope}-panel-funding`} aria-labelledby={`${scope}-tab-funding`} hidden={tab !== "funding"} tabIndex={0}>
      <p className="small muted">Incremental additional capital required to keep vendor cash at zero or above and survival funds above the redline, after the modeled OD. Each amount is additional to earlier rows; arrange it before that period begins. Financing costs of this unarranged capital are not included in the OD case.</p>
      <div className="table-wrap"><table><thead><tr><th>Needed by</th><th>Extra vendor capital</th><th>Extra survival funds</th><th>Additional total</th></tr></thead><tbody>{b.funding_events.map(event => <tr key={event.month}><td>{month(event.month)} · {event.date}</td><td>{money(event.vendor)}</td><td>{money(event.survival)}</td><td><strong>{money(event.total)}</strong></td></tr>)}</tbody></table></div>
    </div>
    <details className="projection-details"><summary>Cash allocation, collection and financing assumptions</summary><ul>{a.policies?.map(policy => <li key={policy}>{policy}</li>)}</ul></details>
    {!!a.calculated_measures?.length && <><h3>Calculated funding actions</h3><div className="projection-actions">{a.calculated_measures.map(item => <article className="compact-row" key={item.action}><strong>{item.action}</strong><p className="small muted">{item.owner} · {item.timing}</p><p>{item.impact}</p><p className="small muted">{item.tradeoff}</p></article>)}</div></>}
  </section>;
}
