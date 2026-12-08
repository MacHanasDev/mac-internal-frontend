"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Loader2, Plus, RefreshCw, Save, Sparkles } from "lucide-react";
import InternalShell from "@/components/InternalShell";
import { analyzeProjection, getProfile, getProjectionBaseline, listProjectionScenarios, saveProjectionScenario, saveProjectionCashBalance, type UserProfile } from "@/lib/api";
import { assumptionFields, FIRST_SCENARIO_GOAL, type Projection, type ProjectionAnalysis, type ProjectionAssumptions, type ProjectionBaseline, type SavedProjectionScenario } from "@/lib/finance-projections";

const money = (n: number) => n.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const access = (u: UserProfile) => [u.role, ...(u.roles || [])].some(r => ["SUPERADMIN", "FIN_ACCOUNTS"].includes(String(r || "").trim().toUpperCase().replace(/-/g, "_")));
type Inputs = Record<keyof ProjectionAssumptions, string>;
const strings = (a: ProjectionAssumptions) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, String(Math.round(v * 100) / 100)])) as Inputs;
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const baselineDate = (b: ProjectionBaseline) => b.cash_balance?.balance_date || b.accounts.map(a => a.balance_date).filter((d): d is string => !!d).sort()[0] || "";
const errorText = (e: unknown) => e instanceof Error ? e.message : "The request could not be completed.";

function Metrics({ projection: p, months }: { projection: Projection; months: number }) {
  const cards = [
    ["First profitable month", p.first_profitable_month === null ? `Not within ${months} months` : `Month ${p.first_profitable_month}`, "Positive monthly earnings before tax; funding may still be needed."],
    ["Cash runway, before new equity", p.runway_months === null ? `At least ${months} months` : `${p.runway_months} months`, "First projected cash exhaustion; includes collection and payment assumptions."],
    ["Minimum equity needed now", money(p.minimum_equity_now), `Covers the peak cash shortfall and ${money(p.cash_reserve)} reserve over ${months} months.`],
    ["Start fundraising", p.fundraising_start_month === null ? "No exhaustion in horizon" : p.fundraising_start_month === 0 ? "Now" : `Within ${p.fundraising_start_month} months`, "Based on the lead time you entered; assumes no new equity for runway."],
  ];
  return <div className="metrics-grid">{cards.map(([label, value, hint]) => <article className="metric-card" key={label}><div className="metric-label">{label}</div><div className="metric-value">{value}</div><p className="small muted">{hint}</p></article>)}</div>;
}

export default function ScenariosPage() {
  const [user, setUser] = useState<UserProfile>();
  const [baseline, setBaseline] = useState<ProjectionBaseline>();
  const [saved, setSaved] = useState<SavedProjectionScenario[]>([]);
  const [name, setName] = useState("Scenario 1 — Profitable as soon as possible");
  const [prompt, setPrompt] = useState(FIRST_SCENARIO_GOAL);
  const [inputs, setInputs] = useState<Inputs>();
  const [balanceDate, setBalanceDate] = useState("");
  const [analysis, setAnalysis] = useState<ProjectionAnalysis>();
  const [selectedId, setSelectedId] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [hasSaved, setHasSaved] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const profile = await getProfile();
        if (!active) return;
        setUser(profile);
        if (!access(profile)) return;
        const results = await Promise.allSettled([getProjectionBaseline(), listProjectionScenarios()]);
        if (!active) return;
        if (results[0].status === "fulfilled") {
          setBaseline(results[0].value);
          setInputs(strings(results[0].value.assumptions));
          setBalanceDate(baselineDate(results[0].value));
        } else setError(errorText(results[0].reason));
        if (results[1].status === "fulfilled") setSaved(results[1].value.items.filter(x => x.assumptions.kind === "ai_projection_v1"));
        else { const message = errorText(results[1].reason); setError(previous => [previous, `Saved scenarios could not load: ${message}`].filter(Boolean).join(" ")); }
      } catch (e) { if (active) setError(errorText(e)); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, []);

  function invalidate() { setAnalysis(undefined); setStatus(""); setHasSaved(false); }
  function newScenario() {
    if (!baseline) return;
    setSelectedId(""); setName(`Scenario ${Math.max(2, saved.length + 1)}`); setPrompt("");
    setInputs(strings(baseline.assumptions)); setBalanceDate(baselineDate(baseline)); invalidate(); setError("");
  }
  function loadScenario(id: string) {
    const scenario = saved.find(x => x.id === id);
    if (!scenario?.assumptions.parameters) return;
    setSelectedId(id); setName(scenario.scenario_name); setPrompt(scenario.assumptions.prompt || "");
    setInputs(strings(scenario.assumptions.parameters));
    setBalanceDate(scenario.assumptions.analysis?.cash_balance?.balance_date || (scenario.assumptions.analysis ? baselineDate(scenario.assumptions.analysis.baseline) : baseline ? baselineDate(baseline) : "")); setAnalysis(scenario.assumptions.analysis); setHasSaved(true); setError("");
    setStatus(`Loaded saved result from ${new Date(scenario.created_at).toLocaleString("en-IN")}. Run again to refresh its data and recommendations.`);
  }
  async function refresh() {
    setBusy(true); setError("");
    try {
      const latest = await getProjectionBaseline();
      setBaseline(latest); setInputs(strings(latest.assumptions)); setBalanceDate(baselineDate(latest)); invalidate();
      setStatus("Inputs reset to the latest backend baseline. Review collection timing and funding assumptions before running.");
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }
  async function saveCash(event?: FormEvent<HTMLFormElement>, useImported = false) {
    event?.preventDefault();
    if (busy || !inputs) return;
    if (!useImported && (!inputs.bank_balance.trim() || !Number.isFinite(Number(inputs.bank_balance)) || Math.abs(Number(inputs.bank_balance)) > 1e12 || !balanceDate || balanceDate > today())) {
      setError("Enter a valid total bank balance and a balance date no later than today."); return;
    }
    setBusy(true); setError("");
    try {
      await saveProjectionCashBalance(useImported ? { source: "imported" } : { source: "manual", amount: Number(inputs.bank_balance), balance_date: balanceDate });
      invalidate();
      const latest = await getProjectionBaseline();
      setBaseline(latest); setInputs({ ...inputs, bank_balance: String(latest.assumptions.bank_balance) }); setBalanceDate(baselineDate(latest));
      setStatus(useImported ? "Using the imported operating balance again." : "Total bank balance and date saved. This replaces the imported operating balance, including your available FDs once. Run analysis to update runway and funding.");
    } catch(e) { setError(errorText(e)); } finally { setBusy(false); }
  }
  async function persist(result: ProjectionAnalysis) {
    const response = await saveProjectionScenario(name.trim(), prompt.trim(), result);
    setSaved(current => [response.item, ...current]); setSelectedId(response.item.id); setHasSaved(true);
    setStatus("Scenario and analysis saved to the backend. Each saved run preserves its assumptions and source snapshot.");
  }
  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!inputs || busy) return;
    if (!name.trim() || prompt.trim().length < 5) { setError("Enter a scenario name and a goal of at least 5 characters."); return; }
    const values = Object.fromEntries(Object.entries(inputs).map(([k, v]) => [k, Number(v)])) as ProjectionAssumptions;
    const invalid = assumptionFields.find(f => !inputs[f.key].trim() || !Number.isFinite(values[f.key]) || values[f.key] < f.min || values[f.key] > f.max || (f.step === 1 && !Number.isInteger(values[f.key])));
    if (invalid) { setError(`Enter a valid value for ${invalid.label}.`); return; }
    if (!balanceDate || balanceDate > today()) { setError("Enter a balance date no later than today."); return; }
    setBusy(true); setError(""); invalidate();
    try {
      const result = await analyzeProjection(prompt.trim(), values, balanceDate);
      setAnalysis(result); setBaseline(result.baseline);
      try { await persist(result); }
      catch (e) { setError(`Analysis complete, but saving failed: ${errorText(e)} Use Save result to retry.`); }
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }
  async function retrySave() {
    if (!analysis) return;
    setBusy(true); setError("");
    try { await persist(analysis); } catch(e) { setError(errorText(e)); } finally { setBusy(false); }
  }

  if (!user) return <main className="main"><p role="status">{loading ? "Loading financial planning…" : error || "Please sign in to continue."}</p>{!loading && <Link href="/login">Sign in</Link>}</main>;
  if (!access(user)) return <InternalShell user={user} active="scenarios"><h1>Scenarios &amp; Projections</h1><p>Finance access is required for this workspace.</p></InternalShell>;
  const p = analysis?.projection;
  return <InternalShell user={user} active="scenarios">
    <header className="topbar"><div><Link className="eyebrow" href="/finance">Financial Cockpit</Link><h1>Scenarios &amp; Projections</h1><p className="muted">Turn a business goal into a profitability, cash runway and funding plan.</p></div><button className="btn primary" onClick={newScenario} disabled={busy || !baseline}><Plus size={16} /> Add scenario</button></header>
    {error && <div className="banner error" role="alert">{error}</div>}
    {status && <div className="banner ok" role="status">{status}</div>}
    {loading && <p role="status">Loading live finance data…</p>}
    {!loading && !baseline && <button className="btn secondary" onClick={refresh} disabled={busy}>Retry loading finance data</button>}
    {baseline && <>
      <section className="panel">
        <div className="panel-header"><div><h2>MacHanas baseline</h2><p className="muted">As of {baseline.as_of} · Monthly averages: {baseline.period_start} to {baseline.period_end} (end exclusive)</p></div><button className="btn secondary" disabled={busy} onClick={refresh}><RefreshCw size={15} /> Refresh &amp; reset inputs</button></div>
        <form className="projection-cash-entry" onSubmit={saveCash}>
          <div className="panel-header"><div><h3>Total bank cash for projections</h3><p className="small muted">Include your operating balance plus available sweep FDs. Enter the combined total; it replaces the imported balance.</p></div><span className="status-pill">{inputs && (Number(inputs.bank_balance) !== baseline.assumptions.bank_balance || balanceDate !== baselineDate(baseline)) ? "Unsaved scenario balance" : baseline.cash_balance?.source === "manual" ? "Manual total incl. FDs" : "Imported operating balance"}</span></div>
          <fieldset className="projection-fieldset form-grid" disabled={busy || !inputs}>
            <label>Total bank balance including available FDs (₹)<input aria-label="Total bank balance including available FDs (₹)" type="number" step="0.01" min={-1e12} max={1e12} required value={inputs?.bank_balance || ""} onChange={e => { if (inputs) setInputs({ ...inputs, bank_balance: e.target.value }); invalidate(); }} /></label>
            <label>Balance as of date<input aria-label="Balance as of date" type="date" required max={today()} value={balanceDate} onChange={e => { setBalanceDate(e.target.value); invalidate(); }} /></label>
            <div className="full button-row"><button className="btn primary" type="submit"><Save size={15} /> Save balance &amp; date</button><button className="btn secondary" type="button" onClick={() => void saveCash(undefined, true)}>Use imported balance</button></div>
          </fieldset>
          <p className="small muted">Imported operating cash: {money(baseline.cash_balance?.imported_amount ?? baseline.assumptions.bank_balance)}. Saved manual totals remain in use until you update them or choose the imported balance. Changing the balance clears the previous projection.</p>
        </form>
        <div className="metrics-grid">{[ ["Monthly customer receipts", baseline.assumptions.monthly_revenue], ["Monthly operating expenses", baseline.assumptions.monthly_expenses], ["Customer outstanding", baseline.assumptions.receivables], ["Supplier outstanding", baseline.assumptions.payables], ["Known loan debt incl. personal interest", baseline.total_known_debt]
        ].map(([label, value]) => <article className="metric-card" key={String(label)}><div className="metric-label">{label}</div><div className="metric-value">{money(Number(value))}</div></article>)}</div>
        <details className="projection-details"><summary>Data sources, statement dates &amp; planning assumptions</summary><p className="small muted">{baseline.source}</p><ul>{baseline.warnings.map((warning, i) => <li key={i}>{warning}</li>)}</ul>{baseline.accounts.map((account, i) => <p className="small" key={i}>{account.bank_name} {account.account_number_masked} · Latest statement balance: {account.balance_date || "Unavailable"}</p>)}</details>
      </section>
      <section className="panel">
        <div className="panel-header"><div><h2>Describe your scenario</h2><p className="muted">Your first scenario is ready. Adjust the assumptions or add your own business goal.</p></div><label className="small">Saved scenarios <select aria-label="Saved scenarios" value={selectedId} onChange={e => e.target.value ? loadScenario(e.target.value) : newScenario()} disabled={busy}><option value="">New scenario</option>{saved.map(s => <option key={s.id} value={s.id}>{s.scenario_name} · {new Date(s.created_at).toLocaleDateString("en-IN")}</option>)}</select></label></div>
        <form onSubmit={run}>
          <fieldset className="projection-fieldset" disabled={busy || !inputs}>
            <div className="form-grid"><label className="full">Scenario name<input required maxLength={150} value={name} onChange={e => { setName(e.target.value); invalidate(); }} /></label><label className="full">What do you want to achieve?<textarea required minLength={5} maxLength={6000} rows={5} value={prompt} placeholder="For example: Become profitable in 6 months while protecting a ₹10 lakh cash reserve. What sales, margins and cost changes are needed?" onChange={e => { setPrompt(e.target.value); invalidate(); }} /></label></div>
            <p className="small muted">The written goal guides AI recommendations. The numbers below drive the calculation. AI suggestions are shown separately so you can review them before applying.</p>
            <details className="projection-details" open><summary>Edit financial assumptions</summary><div className="form-grid projection-inputs">{inputs && assumptionFields.filter(field => field.key !== "bank_balance").map(field => <label key={field.key}>{field.label}<input type="number" required min={field.min} max={field.max} step={field.step || "any"} value={inputs[field.key]} onChange={e => { setInputs({ ...inputs, [field.key]: e.target.value }); invalidate(); }} /><span className="projection-hint">{field.hint}</span></label>)}</div></details>
            <div className="button-row"><button className="btn primary" type="submit"><Sparkles size={16} /> Analyze &amp; save scenario</button></div>
          </fieldset>
        </form>
        {busy && <p role="status" className="button-row"><Loader2 className="projection-spinner" size={16} /> Working on your financial scenario…</p>}
      </section>
    </>}
    {analysis && p && <>
      <section className="panel"><div className="panel-header"><div><h2>Your scenario outlook</h2><p className="muted">Source snapshot: {analysis.baseline.as_of} · Bank cash {money(analysis.assumptions.bank_balance)} as of {analysis.cash_balance?.balance_date || "date not recorded"} · Before any new equity · {analysis.assumptions.months}-month horizon</p></div>{!hasSaved && <button className="btn secondary" onClick={retrySave} disabled={busy}><Save size={15} /> Save result</button>}</div><Metrics projection={p} months={analysis.assumptions.months} />
        <div className="projection-targets"><p><strong>Monthly break-even revenue:</strong> {p.breakeven_revenue === null ? "Not achievable at a non-positive gross margin with these costs" : money(p.breakeven_revenue)}. Revenue above this level produces a pre-tax profit at the entered margin and fixed costs.</p><p><strong>Break-even margin at starting revenue:</strong> {p.required_margin_pct === null ? "Requires positive revenue" : `${p.required_margin_pct.toFixed(1)}%${p.required_margin_pct > 100 ? " — exceeds 100%; revenue or costs must also change" : ""}`}.</p><p className="small muted">Minimum equity = max(0, cash reserve − lowest opening or projected month-end cash). It assumes funds arrive now. Collections of opening dues improve cash, not profit. Monthly profit excludes income tax, capex and loan principal; enter additional cash costs above. Runway is an estimate within the selected horizon, not a guarantee.</p></div>
      </section>
      <section className="panel"><div className="panel-header"><div><h2>AI action plan</h2><p className="muted">Measures based on your goal, MacHanas data and the calculated scenario.</p></div><span className={`status-pill ${analysis.ai_status === "ready" ? "good" : "warn"}`}>{analysis.ai_status === "ready" ? "AI recommendations" : "Calculations only"}</span></div>
        {analysis.ai_status !== "ready" && <p role="status">{analysis.ai_error}</p>}
        {analysis.ai && <><div className="projection-actions">{analysis.ai.measures.map((m, i) => <article className="compact-row" key={i}><strong>{i + 1}. {m.action}</strong><p className="small muted">{m.owner} · {m.timing}</p><p>{m.impact}</p><p className="small muted">Tradeoff: {m.tradeoff}</p></article>)}</div>{analysis.ai.missing_data?.length > 0 && <details className="projection-details" open><summary>Information to confirm</summary><ul>{analysis.ai.missing_data.map((item, i) => <li key={i}>{item}</li>)}</ul></details>}</>}
      </section>
      {analysis.alternatives.length > 0 && <section className="panel"><h2>Possible paths to your goal</h2><p className="muted">AI proposes the assumptions; the backend recalculates every result. These are targets to assess, not promised outcomes.</p><div className="table-wrap"><table><thead><tr><th>Path</th><th>Starting monthly revenue</th><th>Gross margin</th><th>Growth / month</th><th>Cost reduction</th><th>Profitable month</th><th>Runway</th><th>Equity now</th><th /></tr></thead><tbody>{analysis.alternatives.map((alt, i) => <tr key={i}><td><strong>{alt.name}</strong><p className="small muted">{alt.rationale}</p></td><td>{money(alt.assumptions.monthly_revenue)}</td><td>{alt.assumptions.margin_pct}%</td><td>{alt.assumptions.revenue_growth_pct}%</td><td>{alt.assumptions.expense_reduction_pct}%</td><td>{alt.projection.first_profitable_month ?? "Beyond horizon"}</td><td>{alt.projection.runway_months === null ? `≥ ${alt.assumptions.months} months` : `${alt.projection.runway_months} months`}</td><td>{money(alt.projection.minimum_equity_now)}</td><td><button className="btn secondary" disabled={busy} onClick={() => { setInputs(strings(alt.assumptions)); setName(`${name.slice(0, 100)} — ${alt.name.slice(0, 40)}`); setSelectedId(""); invalidate(); setStatus("Alternative assumptions applied. Review them and run analysis to save as a new scenario."); }}>Use this path</button></td></tr>)}</tbody></table></div></section>}
      <section className="panel"><h2>Month-by-month projection</h2><p className="muted">Month 1 is the next planning month. Cash shown before new equity; negative balances identify the funding gap.</p><div className="table-wrap"><table><thead><tr><th>Month</th><th>Revenue</th><th>Pre-tax profit</th><th>Opening dues collected</th><th>Opening suppliers paid</th><th>Loan principal paid</th><th>Net cash flow</th><th>Closing bank cash</th></tr></thead><tbody>{p.rows.map(row => <tr key={row.month}><td>{row.month}</td><td>{money(row.revenue)}</td><td className={row.profit < 0 ? "projection-negative" : "projection-positive"}>{money(row.profit)}</td><td>{money(row.opening_receivable_collections)}</td><td>{money(row.opening_payable_payments)}</td><td>{money(row.principal)}</td><td>{money(row.cash_flow)}</td><td className={row.closing_cash < 0 ? "projection-negative" : "projection-positive"}>{money(row.closing_cash)}</td></tr>)}</tbody></table></div></section>
    </>}
  </InternalShell>;
}
