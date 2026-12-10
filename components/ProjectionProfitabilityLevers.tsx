"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, RefreshCw, Save, Sparkles } from "lucide-react";
import ProjectionWorkingCapital from "./ProjectionWorkingCapital";
import { calculateProfitabilityLevers, getProfitabilityLevers, saveProfitabilityLevers, suggestProfitabilityLevers } from "@/lib/api";
import { leverActions, leverInputs, parseLeverInputs, profitabilityFields, sameLeverValues, type LeverEvaluation, type LeverInputs, type ProfitabilityLeverPlan } from "@/lib/profitability-levers";

const money = (value: number) => value.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const when = (value: number | null) => value == null ? "Not within horizon" : value === 0 ? "Now" : `Month ${value}`;
const signed = (value: number) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${money(Math.abs(value))}`;
const dateTime = (value: string) => new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
const errorText = (error: unknown) => error instanceof Error ? error.message : "The lever outlook could not be updated.";
const tabs = [{ id: "levers", label: "Editable levers" }, { id: "history", label: "Accounting basis & cases" }, { id: "impact", label: "Each lever’s impact" }, { id: "cash", label: "Cash & funding" }, { id: "profit", label: "Monthly profitability" }] as const;

export default function ProjectionProfitabilityLevers({ scenarioId, initialPlan, onSaved }: {
  scenarioId: string;
  initialPlan?: ProfitabilityLeverPlan;
  onSaved: (plan: ProfitabilityLeverPlan) => void;
}) {
  const cached = initialPlan?.source_id === scenarioId && initialPlan.schema_version === 1 && initialPlan.calibration_version === 2 ? initialPlan : undefined;
  const [plan, setPlan] = useState(cached);
  const [inputs, setInputs] = useState<LeverInputs | undefined>(cached && leverInputs(cached.values));
  const [evaluation, setEvaluation] = useState<LeverEvaluation | undefined>(cached?.evaluation);
  const [tab, setTab] = useState<(typeof tabs)[number]["id"]>("levers");
  const [busy, setBusy] = useState(!cached);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [retry, setRetry] = useState(0);
  const actionController = useRef<AbortController | null>(null);
  const parsed = useMemo(() => inputs ? parseLeverInputs(inputs) : {}, [inputs]);
  const signature = parsed.values ? JSON.stringify(parsed.values) : "";
  const resultSignature = evaluation ? JSON.stringify(evaluation.values) : "";
  const stale = !!parsed.values && !!evaluation && !sameLeverValues(parsed.values, evaluation.values);
  const dirty = !!plan && !!parsed.values && !sameLeverValues(parsed.values, plan.values);

  useEffect(() => () => actionController.current?.abort(), []);
  useEffect(() => {
    if (cached) return;
    let active = true;
    const controller = new AbortController();
    (async () => {
      try {
        const response = await getProfitabilityLevers(scenarioId, controller.signal);
        if (!active) return;
        const result = response.plan || (await suggestProfitabilityLevers(scenarioId, controller.signal)).plan;
        if (!active) return;
        setPlan(result); setInputs(leverInputs(result.values)); setEvaluation(result.evaluation);
        setStatus("AI targets loaded. The saved baseline is unchanged.");
        onSaved(result);
      } catch (reason) { if (active) setError(errorText(reason)); }
      finally { if (active) setBusy(false); }
    })();
    return () => { active = false; controller.abort(); };
    // A new saved outlook mounts a new editor via its scenario key. Saving in this editor
    // updates the parent cache without starting a second suggestion request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenarioId]);

  useEffect(() => {
    if (!plan || !signature || busy || !evaluation || sameLeverValues(JSON.parse(signature), evaluation.values)) return;
    let active = true;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const result = await calculateProfitabilityLevers(scenarioId, JSON.parse(signature), plan.source_fingerprint, controller.signal);
        if (active) { setEvaluation(result); setError(""); setStatus("Impact recalculated from the saved snapshot. No AI request was made."); }
      } catch (reason) { if (active) setError(errorText(reason)); }
    }, 450);
    return () => { active = false; window.clearTimeout(timer); controller.abort(); };
    // Serialized values keep requests tied to exactly the inputs shown, with abort guards
    // so an older response cannot replace a newer edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenarioId, plan?.source_fingerprint, signature, resultSignature, busy, retry]);

  async function refreshAI() {
    actionController.current?.abort();
    const controller = new AbortController(); actionController.current = controller;
    setBusy(true); setError("");
    try {
      const result = (await suggestProfitabilityLevers(scenarioId, controller.signal)).plan;
      setPlan(result); setInputs(leverInputs(result.values)); setEvaluation(result.evaluation); onSaved(result);
      setStatus("New AI targets prepared and saved. Review their assumptions and execution risks.");
    } catch (reason) { if (!controller.signal.aborted) setError(errorText(reason)); }
    finally { if (!controller.signal.aborted) setBusy(false); }
  }
  async function save() {
    if (!plan || !parsed.values || stale || busy) return;
    actionController.current?.abort();
    const controller = new AbortController(); actionController.current = controller;
    setBusy(true); setError("");
    try {
      const result = (await saveProfitabilityLevers(scenarioId, parsed.values, plan.source_fingerprint, controller.signal)).plan;
      setPlan(result); setEvaluation(result.evaluation); setInputs(leverInputs(result.values)); onSaved(result);
      setStatus("Lever values and their outlook saved. They will reopen without another AI run.");
    } catch (reason) { if (!controller.signal.aborted) setError(errorText(reason)); }
    finally { if (!controller.signal.aborted) setBusy(false); }
  }
  const s = evaluation?.summary, b = evaluation?.baseline_summary;
  const fundingDate = evaluation?.preview.projection.rows.find(row => row.month === s?.first_funding_month)?.period_start;
  const custom = !!plan && !!parsed.values && !sameLeverValues(parsed.values, plan.suggested_values);
  return <section className="panel profitability-levers" aria-label="Profitability levers">
    <div className="panel-header"><div><h2>Levers to make MacHanas profitable</h2><p className="muted">Historical accounting defaults are prefilled. Edit a lever to test an improvement and update the combined outlook automatically.</p></div><span className="status-pill">{dirty ? "Your unsaved what-if" : "Saved lever outlook"}</span></div>
    {busy && <p className="button-row" role="status"><Loader2 size={16} className="projection-spinner" /> {plan ? "Saving or refreshing the lever outlook…" : "Loading AI targets for the saved scenario…"}</p>}
    {error && <div className="banner error" role="alert">{error} <button className="btn secondary" type="button" disabled={busy} onClick={() => { setError(""); if (plan) setRetry(value => value+1); else void refreshAI(); }}>Retry</button></div>}
    {plan && <><p>{plan.summary}</p><p className="small muted">AI targets prepared {dateTime(plan.generated_at)} · MacHanas source data as of {plan.source_as_of} · Last saved {dateTime(plan.saved_at)}. Historical defaults use completed months; custom cost/margin changes apply from month 1 in the calculation. Your bank cash and dated debt policy stay fixed.</p>
      <p className="small muted">Accounting {plan.historical_evidence.recent_start}–{plan.historical_evidence.end}: weighted gross margin {plan.historical_evidence.recent_margin_pct.toFixed(2)}%, average monthly revenue {money(plan.historical_evidence.recent_monthly_revenue)}. Six-month weighted margin {plan.historical_evidence.six_month_margin_pct.toFixed(2)}%; recent revenue versus the prior three months {plan.historical_evidence.revenue_change_pct?.toFixed(2)}%. Default growth is 0% stabilization; no sales uplift or unconfirmed salary/overhead cuts.</p>
      <p className="small muted">Opening cash is earmarked for {plan.suggested_values.survival_initial_months} months of salary and overhead, with the remainder for vendors and the existing OD. The redline remains five months. This allocation minimizes extra funding among tested feasible allocations; it does not improve operating profitability.</p>
      <div className="button-row"><button className="btn secondary" type="button" disabled={busy} onClick={() => { setInputs(leverInputs(plan.suggested_values)); setError(""); }}>Restore historical defaults</button><button className="btn secondary" type="button" disabled={busy} onClick={() => { setInputs(leverInputs(plan.evaluation.baseline_values)); setError(""); }}>Use saved baseline</button><button className="btn secondary" type="button" disabled={busy} onClick={refreshAI}><RefreshCw size={15} /> Refresh AI suggestions</button><button className="btn primary" type="button" disabled={busy || stale || !dirty || !parsed.values} onClick={save}><Save size={15} /> Save lever outlook</button></div>
      {custom && <p className="banner warn">Your values differ from the historical defaults. Any higher sales, margin or growth, or lower costs, are improvement assumptions to validate against orders, costed jobs and approved budgets.</p>}
      {parsed.error && <p role="alert" className="projection-negative">{parsed.error} The displayed result is the last valid calculation.</p>}
      {stale && !error && !parsed.error && <p role="status" className="small">Recalculating impact… The displayed figures will update when the calculation completes.</p>}
      {status && !stale && <p role="status" className="small muted">{status}</p>}
      {s && b && <div className={`metrics-grid profitability-lever-metrics ${stale || parsed.error ? "projection-pending" : ""}`} aria-busy={stale}>
        <article className="metric-card"><div className="metric-label">First profitable month</div><div className="metric-value">{when(s.first_profitable_month)}</div><p className="small muted">Saved baseline: {when(b.first_profitable_month)}.</p></article>
        <article className="metric-card"><div className="metric-label">Final month pre-tax profit</div><div className="metric-value">{money(s.final_month_profit)}</div><p className="small muted">Change: {signed(s.final_month_profit-b.final_month_profit)} per month.</p></article>
        <article className="metric-card"><div className="metric-label">Extra funds for both cash buckets</div><div className="metric-value">{money(s.extra_funding)}</div><p className="small muted">Change: {signed(s.extra_funding-b.extra_funding)}. First needed: {when(s.first_funding_month)}{fundingDate ? ` (from ${fundingDate})` : ""}. Vendor: {money(s.vendor_funding)} · Survival: {money(s.survival_funding)}.</p></article>
        <article className="metric-card"><div className="metric-label">Five-month survival redline</div><div className="metric-value">{when(s.reserve_redline_month)}</div><p className="small muted">Survival funds reach zero: {when(s.survival_zero_month)}.</p></article>
      </div>}
      {evaluation && !evaluation.goal_met && <p className="banner warn">These values do not support a profitability date within the saved {evaluation.preview.assumptions.months}-month horizon. The historical reference cases remain loss-making even at the highest observed monthly margin. Test explicit operating improvements; a loan or OD draw is not profit.</p>}
      <div className="view-tabs" role="tablist" aria-label="Profitability lever views">{tabs.map((item,index) => <button type="button" key={item.id} id={`lever-tab-${item.id}`} className={`tab-button ${tab === item.id ? "active" : ""}`} role="tab" aria-selected={tab === item.id} aria-controls={`lever-panel-${item.id}`} tabIndex={tab === item.id ? 0 : -1} onClick={() => setTab(item.id)} onKeyDown={event => {
        if (!["ArrowLeft","ArrowRight","Home","End"].includes(event.key)) return;
        event.preventDefault(); const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length-1 : (index+(event.key === "ArrowRight" ? 1 : -1)+tabs.length)%tabs.length;
        setTab(tabs[next].id); document.getElementById(`lever-tab-${tabs[next].id}`)?.focus();
      }}>{item.label}</button>)}</div>
      <div role="tabpanel" id="lever-panel-levers" aria-labelledby="lever-tab-levers" hidden={tab !== "levers"} tabIndex={0}>
        <div className="profitability-lever-grid">{inputs && profitabilityFields.map(field => {
          const impact = evaluation?.impacts.find(item => item.key === field.key);
          const format = (value: number) => field.unit === "money" ? money(value) : `${value.toLocaleString("en-IN",{maximumFractionDigits:2})}${field.unit === "percent" ? "%" : ` ${field.unit}`}`;
          return <article className="profitability-lever-card" key={field.key}><div className="panel-header"><strong>{field.label}</strong><span className="status-pill">{field.category}</span></div><p className="small muted">Baseline {format(plan.evaluation.baseline_values[field.key])} · Historical default {format(plan.suggested_values[field.key])}</p>
            <label>Your target {field.unit === "money" ? "(₹)" : field.unit === "percent" ? "(%)" : `(${field.unit})`}<input aria-label={`${field.label} target`} type="number" min={field.min} max={field.max} step={field.step} value={inputs[field.key]} disabled={busy} onChange={event => { setInputs({ ...inputs, [field.key]: event.target.value }); setError(""); }} /></label>
            <p className="projection-hint">{field.hint}</p><p className="small"><strong>Action to review:</strong> {leverActions[field.key]}</p>
            {impact && <p className="small profitability-isolated-impact">This lever alone: final-month profit {signed(impact.final_month_profit_change)}; extra funding {signed(impact.funding_change)} versus the saved baseline.</p>}
          </article>;
        })}</div>
      </div>
      <div role="tabpanel" id="lever-panel-history" aria-labelledby="lever-tab-history" hidden={tab !== "history"} tabIndex={0}>
        <p>{plan.historical_evidence.policy} The partial accounting month containing the source date ({plan.source_as_of}) is excluded.</p>
        <p>Indicative pre-tax break-even revenue: <strong>{plan.historical_evidence.break_even_revenue == null ? "Unavailable" : money(plan.historical_evidence.break_even_revenue)} per month</strong> at the historical default margin, or <strong>{plan.historical_evidence.break_even_at_best_margin == null ? "Unavailable" : money(plan.historical_evidence.break_even_at_best_margin)}</strong> at the highest observed margin ({plan.historical_evidence.best_month_margin_pct.toFixed(2)}%). These sales levels are not supported by the recent average of {money(plan.historical_evidence.recent_monthly_revenue)}.</p>
        <p className="small muted">{plan.historical_evidence.threshold_note} Improving margin toward {plan.historical_evidence.best_month_margin_pct.toFixed(2)}% is an execution target; achieving it consistently has not been established.</p>
        <div className="table-wrap"><table><caption>Saved reference cases over {evaluation?.preview.assumptions.months} months; these stay fixed while you edit your what-if above.</caption><thead><tr><th>Case</th><th>Margin / monthly growth</th><th>Profitability</th><th>Extra vendor capital</th><th>Extra salary &amp; overhead funds</th><th>First funds needed</th><th>Survival zero</th></tr></thead><tbody>{plan.historical_evidence.cases.map(item => <tr key={item.id}><td>{item.name}</td><td>{item.values.margin_pct.toFixed(2)}% / {item.values.revenue_growth_pct.toFixed(2)}%</td><td>{when(item.summary.first_profitable_month)}</td><td>{money(item.summary.vendor_funding)}</td><td>{money(item.summary.survival_funding)}</td><td>{when(item.summary.first_funding_month)}</td><td>{when(item.summary.survival_zero_month)}</td></tr>)}</tbody></table></div>
        <p className="small muted">Extra funding protects the five-month salary/overhead reserve across the horizon, in addition to existing bank cash and the vendor-only OD. It is not all vendor working capital, and is not a claim that a loan creates profit. The VelTech anniversary repayment remains a conservative provision pending a confirmed schedule.</p>
        <div className="table-wrap"><table><caption>Accounting Margin by Period — completed months</caption><thead><tr><th>Month</th><th>Revenue</th><th>Costed revenue</th><th>Gross profit</th><th>Margin</th></tr></thead><tbody>{plan.historical_evidence.months.map(month => <tr key={month.month}><td>{month.month}</td><td>{money(month.revenue)}</td><td>{money(month.costed_revenue)}</td><td>{money(month.margin_amount)}</td><td>{(100*month.margin_amount/month.costed_revenue).toFixed(2)}%</td></tr>)}</tbody></table></div>
      </div>
      <div role="tabpanel" id="lever-panel-impact" aria-labelledby="lever-tab-impact" hidden={tab !== "impact"} tabIndex={0}>
        <p className="small muted">Each row changes only that lever from the saved baseline. The combined cards above recalculate all current targets together. Individual effects do not add exactly because growth, interest and cash allocation interact.</p>
        <div className="table-wrap"><table><thead><tr><th>Lever</th><th>Month 1 profit change</th><th>Final-month profit change</th><th>Extra funding change</th><th>Profitable month alone</th><th>Survival redline alone</th></tr></thead><tbody>{evaluation?.impacts.map(impact => <tr key={impact.key}><td>{profitabilityFields.find(field => field.key === impact.key)?.label}</td><td>{signed(impact.first_month_profit_change)}</td><td>{signed(impact.final_month_profit_change)}</td><td>{signed(impact.funding_change)}</td><td>{when(impact.first_profitable_month)}</td><td>{when(impact.reserve_redline_month)}</td></tr>)}</tbody></table></div>
      </div>
      <div role="tabpanel" id="lever-panel-cash" aria-labelledby="lever-tab-cash" hidden={tab !== "cash"} tabIndex={0}>{evaluation && <ProjectionWorkingCapital analysis={evaluation.preview} />}</div>
      <div role="tabpanel" id="lever-panel-profit" aria-labelledby="lever-tab-profit" hidden={tab !== "profit"} tabIndex={0}>
        <p className="small muted">Operating profit = gross profit − salaries − overhead. Pre-tax profit also deducts accrued interest. Loan principal affects cash only.</p>
        <div className="table-wrap"><table><thead><tr><th>Month</th><th>Revenue</th><th>Gross profit</th><th>Salary</th><th>Overhead</th><th>Operating profit</th><th>Interest expense</th><th>Pre-tax profit</th><th>Principal paid</th><th>Closing cash</th></tr></thead><tbody>{evaluation?.preview.projection.rows.map(row => <tr key={row.month}><td>{row.month}<div className="small muted">{row.period_start} to {row.period_end}</div></td><td>{money(row.revenue)}</td><td>{money(row.gross_profit || 0)}</td><td>{money(row.salary || 0)}</td><td>{money(row.operating_expenses || 0)}</td><td>{money(row.operating_profit || 0)}</td><td>{money(row.interest_expense || 0)}</td><td className={row.profit < 0 ? "projection-negative" : "projection-positive"}>{money(row.profit)}</td><td>{money(row.principal)}</td><td>{money(row.closing_cash)}</td></tr>)}</tbody></table></div>
      </div>
      {!!plan.risks.length && <details className="projection-details"><summary>AI target assumptions &amp; execution risks</summary><ul>{plan.risks.map((risk,index) => <li key={index}>{risk}</li>)}</ul></details>}
    </>}
    {!plan && !busy && !error && <button className="btn primary" type="button" onClick={refreshAI}><Sparkles size={16} /> Prepare AI targets</button>}
  </section>;
}
