"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Loader2, Plus, RefreshCw, Save, Sparkles } from "lucide-react";
import InternalShell from "@/components/InternalShell";
import ProjectionHistoricalAssumptions from "@/components/ProjectionHistoricalAssumptions";
import ProjectionWorkingCapital from "@/components/ProjectionWorkingCapital";
import ProjectionDebtSchedule from "@/components/ProjectionDebtSchedule";
import ProjectionScenarioDialog from "@/components/ProjectionScenarioDialog";
import { analyzeProjection, deleteProjectionScenario, renameProjectionScenario, restoreProjectionScenario, getProfile, getProjectionBaseline, listProjectionScenarios, saveProjectionScenario, saveProjectionCashBalance, type UserProfile } from "@/lib/api";
import { assumptionFields, projectionInputs, latestProjectionOutlooks, projectionScenarioKey, FIRST_SCENARIO_GOAL, type Projection, type ProjectionAnalysis, type ProjectionAssumptions, type ProjectionBaseline, type SavedProjectionScenario } from "@/lib/finance-projections";

const money = (n: number) => n.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const access = (u: UserProfile) => [u.role, ...(u.roles || [])].some(r => ["SUPERADMIN", "FIN_ACCOUNTS"].includes(String(r || "").trim().toUpperCase().replace(/-/g, "_")));
type Inputs = Record<keyof ProjectionAssumptions, string>;
const strings = (a: ProjectionAssumptions, b?: ProjectionBaseline) => Object.fromEntries(Object.entries(projectionInputs(a,b)).map(([k, v]) => [k, String(Math.round(v * 100) / 100)])) as Inputs;
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const baselineDate = (b: ProjectionBaseline) => b.cash_balance?.balance_date || b.accounts.map(a => a.balance_date).filter((d): d is string => !!d).sort()[0] || "";
const errorText = (e: unknown) => e instanceof Error ? e.message : "The request could not be completed.";

function Metrics({ projection: p, months, extension }: { projection: Projection; months: number; extension?: ProjectionAnalysis["runway_extension"] }) {
  const extended = p.runway_months === null && extension?.runway_months !== null && extension?.runway_months !== undefined;
  const fundraiseMonth = extended ? extension?.fundraising_start_month : p.fundraising_start_month;
  const cards = p.buckets ? [
    ["First profitable month", p.first_profitable_month === null ? `Not within ${months} months` : `Month ${p.first_profitable_month}`, "After salary, operating costs and accrued interest. Principal is cash-only."],
    ["Survival funds reach zero", p.buckets.first_zero_month === null ? `Not within ${months} months` : p.buckets.first_zero_month === 0 ? "Now" : `Month ${p.buckets.first_zero_month}`, "Separate from vendor cash and vendor-only OD capacity."],
    ["Additional funds for both buckets", money(p.buckets.additional_funding), "Beyond the configured vendor OD; includes protection of the survival reserve. Not all funding must be equity."],
    ["Survival reserve redline", p.buckets.first_redline_month === null ? "Protected throughout horizon" : p.buckets.first_redline_month === 0 ? "Now" : `Month ${p.buckets.first_redline_month}`, `${money(p.buckets.reserve)} must remain protected for salary and overhead.`],
  ] : [
    ["First profitable month", p.first_profitable_month === null ? `Not within ${months} months` : `Month ${p.first_profitable_month}`, "Positive monthly earnings before tax; funding may still be needed."],
    ["Cash runway, before new equity", extended ? `≈ ${extension?.runway_months} months` : p.runway_months === null ? `At least ${months} months` : `${p.runway_months} months`, extended ? `Estimated using a ${extension?.months}-month extension of the same assumptions. Funding requirement below is for ${months} months.` : "First projected cash exhaustion; includes collection and payment assumptions."],
    ["Minimum equity needed now", money(p.minimum_equity_now), `Covers the peak cash shortfall and ${money(p.cash_reserve)} reserve over ${months} months.`],
    ["Start fundraising", fundraiseMonth == null ? "No exhaustion in horizon" : fundraiseMonth === 0 ? "Now" : `Within ${fundraiseMonth} months`, "Based on the lead time you entered; assumes no new equity for runway."],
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
  const [draftAnalysis, setAnalysis] = useState<ProjectionAnalysis>();
  const [tab, setTab] = useState<"outlooks" | "edit">("outlooks");
  const [outlookId, setOutlookId] = useState("");
  const [scenarioKey, setScenarioKey] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [draftHasSaved, setHasSaved] = useState(false);
  const [datedSnapshot, setDatedSnapshot] = useState(false);
  const [management, setManagement] = useState<{ action: "rename" | "delete"; scenario: SavedProjectionScenario }>();
  const [managementError, setManagementError] = useState("");
  const [deletedScenario, setDeletedScenario] = useState<{ id: string; name: string }>();

  const latestOutlooks = latestProjectionOutlooks(saved);
  const viewedScenario = saved.find(s => s.id === outlookId);
  const analysis = tab === "outlooks" ? viewedScenario?.assumptions.analysis : draftAnalysis;
  const hasSaved = tab === "outlooks" || draftHasSaved;

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const profile = await getProfile();
        if (!active) return;
        setUser(profile);
        if (!access(profile)) return;
        const requested = new URLSearchParams(window.location.search).get("scenario");
        const results = await Promise.allSettled([getProjectionBaseline(), listProjectionScenarios(requested)]);
        if (!active) return;
        if (results[0].status === "fulfilled") {
          setBaseline(results[0].value);
          setInputs({ ...strings(results[0].value.assumptions), ...(results[0].value.accounting_margin?.available === false ? { margin_pct: "" } : {}) });
          setBalanceDate(baselineDate(results[0].value));
        } else setError(errorText(results[0].reason));
        if (results[1].status === "fulfilled") {
          const scenarios = results[1].value.items.filter(x => x.assumptions.kind === "ai_projection_v1" && !x.assumptions.deleted_at);
          setSaved(scenarios);
          const selected = scenarios.find(x => x.id === requested) || latestProjectionOutlooks(scenarios)[0];
          if (selected?.assumptions.parameters) {
            setSelectedId(selected.id); setOutlookId(selected.id); setScenarioKey(projectionScenarioKey(selected)); setName(selected.scenario_name); setPrompt(selected.assumptions.prompt || "");
            setInputs(strings(selected.assumptions.parameters, results[0].status === "fulfilled" ? results[0].value : selected.assumptions.analysis?.baseline)); setAnalysis(selected.assumptions.analysis); setDatedSnapshot(!!selected.assumptions.analysis?.debt_schedule && selected.assumptions.analysis?.model_version !== 2); setHasSaved(true);
            setBalanceDate(selected.assumptions.analysis?.cash_balance?.balance_date || "");
            setStatus("Saved outlook loaded. No analysis was run.");
          }
        }
        else { const message = errorText(results[1].reason); setError(previous => [previous, `Saved scenarios could not load: ${message}`].filter(Boolean).join(" ")); }
      } catch (e) { if (active) setError(errorText(e)); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, []);

  function invalidate() { setAnalysis(undefined); setStatus(""); setHasSaved(false); }
  function newScenario() {
    if (!baseline) return;
    setTab("edit"); setScenarioKey(crypto.randomUUID()); setDatedSnapshot(false); setSelectedId(""); setName(`Scenario ${Math.max(2, saved.length + 1)}`); setPrompt("");
    setInputs({ ...strings(baseline.assumptions), ...(baseline.accounting_margin?.available === false ? { margin_pct: "" } : {}) }); setBalanceDate(baselineDate(baseline)); invalidate(); setError("");
  }
  function loadScenario(id: string) {
    const scenario = saved.find(x => x.id === id);
    if (!scenario?.assumptions.parameters) return;
    setTab("edit"); setScenarioKey(projectionScenarioKey(scenario)); setSelectedId(id); setName(scenario.scenario_name); setPrompt(scenario.assumptions.prompt || "");
    setInputs(strings(scenario.assumptions.parameters, baseline)); setDatedSnapshot(!!scenario.assumptions.analysis?.debt_schedule && scenario.assumptions.analysis?.model_version !== 2);
    setBalanceDate(scenario.assumptions.analysis?.cash_balance?.balance_date || (scenario.assumptions.analysis ? baselineDate(scenario.assumptions.analysis.baseline) : baseline ? baselineDate(baseline) : "")); setAnalysis(scenario.assumptions.analysis); setHasSaved(true); setError("");
    setStatus(`Loaded saved result from ${new Date(scenario.created_at).toLocaleString("en-IN")}. Its saved outlook remains available in Saved outlooks while you edit.`);
  }
  async function refresh() {
    setBusy(true); setError("");
    try {
      const latest = await getProjectionBaseline();
      setDatedSnapshot(false); setBaseline(latest); setInputs({ ...strings(latest.assumptions), ...(latest.accounting_margin?.available === false ? { margin_pct: "" } : {}) }); setBalanceDate(baselineDate(latest)); invalidate();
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
    const key = scenarioKey || crypto.randomUUID();
    setScenarioKey(key);
    const response = await saveProjectionScenario(name.trim(), prompt.trim(), result, key);
    setSaved(current => [response.item, ...current]); setSelectedId(response.item.id); setOutlookId(response.item.id); setTab("outlooks"); setHasSaved(true);
    window.history.replaceState(null, "", `?scenario=${encodeURIComponent(response.item.id)}`);
    setStatus("Latest outlook saved. Reopen it from Saved outlooks anytime without running analysis again.");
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
  async function manageScenario(updatedName: string) {
    if (!management || busy) return;
    const { action, scenario } = management;
    const key = projectionScenarioKey(scenario);
    if (action === "rename" && (!updatedName || updatedName.length > 150)) { setManagementError("Enter a scenario name between 1 and 150 characters."); return; }
    setBusy(true); setManagementError(""); setError("");
    try {
      if (action === "rename") {
        const response = await renameProjectionScenario(scenario.id, updatedName);
        setSaved(current => [...response.items, ...current.filter(item => projectionScenarioKey(item) !== key)]);
        if (scenarioKey === key) { setName(updatedName); setScenarioKey(key); }
        setStatus("Scenario renamed. Its saved outlook and financial assumptions are unchanged.");
      } else {
        await deleteProjectionScenario(scenario.id);
        const remaining = saved.filter(item => projectionScenarioKey(item) !== key);
        setSaved(remaining); setDeletedScenario({ id: scenario.id, name: scenario.scenario_name });
        if (saved.some(item => item.id === outlookId && projectionScenarioKey(item) === key)) {
          const next = latestProjectionOutlooks(remaining)[0];
          setOutlookId(next?.id || "");
          window.history.replaceState(null, "", next ? `?scenario=${encodeURIComponent(next.id)}` : window.location.pathname);
        }
        if (scenarioKey === key) {
          setSelectedId(""); setScenarioKey(""); setName("New scenario"); setPrompt(FIRST_SCENARIO_GOAL); setDatedSnapshot(false); invalidate();
          if (baseline) { setInputs({ ...strings(baseline.assumptions), ...(baseline.accounting_margin?.available === false ? { margin_pct: "" } : {}) }); setBalanceDate(baselineDate(baseline)); }
        }
        setStatus("Scenario deleted from the list.");
      }
      setManagement(undefined);
    } catch (e) { setManagementError(errorText(e)); } finally { setBusy(false); }
  }
  async function undoDelete() {
    if (!deletedScenario || busy) return;
    setBusy(true); setError("");
    try {
      const response = await restoreProjectionScenario(deletedScenario.id);
      const ids = new Set(response.items.map(item => item.id));
      setSaved(current => [...response.items, ...current.filter(item => !ids.has(item.id))]);
      const restored = latestProjectionOutlooks(response.items)[0];
      if (restored) { setOutlookId(restored.id); window.history.replaceState(null, "", `?scenario=${encodeURIComponent(restored.id)}`); }
      setTab("outlooks"); setDeletedScenario(undefined); setStatus("Scenario and saved outlooks restored.");
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }
  async function retrySave() {
    if (!draftAnalysis) return;
    setBusy(true); setError("");
    try { await persist(draftAnalysis); } catch(e) { setError(errorText(e)); } finally { setBusy(false); }
  }

  if (!user) return <main className="main"><p role="status">{loading ? "Loading financial planning…" : error || "Please sign in to continue."}</p>{!loading && <Link href="/login">Sign in</Link>}</main>;
  if (!access(user)) return <InternalShell user={user} active="scenarios"><h1>Scenarios &amp; Projections</h1><p>Finance access is required for this workspace.</p></InternalShell>;
  const p = analysis?.projection;
  const history = analysis?.baseline.historical_trends || baseline?.historical_trends;
  return <InternalShell user={user} active="scenarios">
    <header className="topbar"><div><Link className="eyebrow" href="/finance">Financial Cockpit</Link><h1>Scenarios &amp; Projections</h1><p className="muted">Turn a business goal into a profitability, cash runway and funding plan.</p></div><button className="btn primary" onClick={newScenario} disabled={busy || !baseline}><Plus size={16} /> Add scenario</button></header>
    {error && <div className="banner error" role="alert">{error}</div>}
    {status && <div className="banner ok" role="status">{status}</div>}
    {deletedScenario && <div className="banner projection-undo"><span>Deleted “{deletedScenario.name}”.</span><button type="button" className="btn secondary" disabled={busy} onClick={undoDelete}>Undo delete</button></div>}
    {management && <ProjectionScenarioDialog action={management.action} scenarioName={management.scenario.scenario_name} busy={busy} error={managementError} onClose={() => setManagement(undefined)} onSubmit={manageScenario} />}
    {loading && <p role="status">Loading live finance data…</p>}
    {baseline && baseline.model_version !== 2 && <div className="banner">Restart the backend to activate salary separation, two cash buckets and credit modeling for new analyses. Saved outlooks remain available.</div>}
    {!loading && !baseline && <button className="btn secondary" onClick={refresh} disabled={busy}>Retry loading finance data</button>}
    <div className="view-tabs" role="tablist" aria-label="Scenario workspace">
      {(["outlooks", "edit"] as const).map((value, index) => <button key={value} id={`scenario-tab-${value}`} role="tab" type="button" disabled={busy} className={`tab-button ${tab === value ? "active" : ""}`} aria-selected={tab === value} aria-controls={`scenario-panel-${value}`} tabIndex={tab === value ? 0 : -1} onClick={() => setTab(value)} onKeyDown={event => {
        const tabs = ["outlooks", "edit"] as const;
        const next = event.key === "Home" ? 0 : event.key === "End" ? 1 : ["ArrowRight", "ArrowLeft"].includes(event.key) ? (index + 1) % 2 : null;
        if (next !== null) { event.preventDefault(); setTab(tabs[next]); document.getElementById(`scenario-tab-${tabs[next]}`)?.focus(); }
      }}>{value === "outlooks" ? "Saved outlooks" : "Create & edit scenario"}</button>)}
    </div>
    <div role="tabpanel" id={`scenario-panel-${tab}`} aria-labelledby={`scenario-tab-${tab}`} tabIndex={0}>
    {tab === "outlooks" && <section className="panel">
      <h2>Saved scenario outlooks</h2><p className="muted">The latest completed outlook for each scenario, saved with its assumptions, cash forecast and AI action plan. Viewing a saved outlook does not run AI or recalculate it.</p>
      {!loading && latestOutlooks.length === 0 && <p>No saved outlooks yet. Create a scenario and analyze it once; its result will be saved automatically.</p>}
      {latestOutlooks.length > 0 && <div className="table-wrap"><table><thead><tr><th>Scenario</th><th>Outlook saved</th><th>Runway</th><th>Additional funding</th><th>Profitable month</th><th>Actions</th></tr></thead><tbody>{latestOutlooks.map(scenario => {
        const result = scenario.assumptions.analysis!;
        const runway = result.projection.runway_months ?? result.runway_extension?.runway_months;
        return <tr key={scenario.id} className={outlookId === scenario.id ? "projection-selected-row" : undefined}><td><strong>{scenario.scenario_name}</strong><p className="small muted">Data as of {result.baseline.as_of} · {result.assumptions.months}-month horizon</p></td><td>{new Date(scenario.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</td><td>{runway == null ? `At least ${result.assumptions.months} months` : `${result.projection.runway_months == null ? "≈ " : ""}${runway} months`}</td><td>{money(result.projection.minimum_equity_now)}</td><td>{result.projection.first_profitable_month == null ? `Not within ${result.assumptions.months} months` : `Month ${result.projection.first_profitable_month}`}</td><td><div className="projection-scenario-actions"><button type="button" className="btn secondary" disabled={busy} aria-pressed={outlookId === scenario.id} onClick={() => {
          setOutlookId(scenario.id); setStatus("Showing the saved outlook. No analysis was run.");
          window.history.replaceState(null, "", `?scenario=${encodeURIComponent(scenario.id)}`);
          requestAnimationFrame(() => document.getElementById("scenario-outlook-heading")?.focus());
        }}>View outlook</button><button type="button" className="btn secondary" disabled={busy || !baseline} onClick={() => loadScenario(scenario.id)}>View / edit inputs</button><button type="button" className="btn secondary" disabled={busy} onClick={() => { setManagementError(""); setManagement({ action: "rename", scenario }); }}>Rename</button><button type="button" className="btn secondary projection-delete" disabled={busy} onClick={() => { setManagementError(""); setManagement({ action: "delete", scenario }); }}>Delete</button></div></td></tr>;
      })}</tbody></table></div>}
      <p className="small muted">Results reflect the data and assumptions at the time they were saved. To update an outlook, open its inputs and explicitly analyze again. Previous saved runs are retained.</p>
    </section>}
    {baseline && tab === "edit" && <>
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
        <div className="metrics-grid">{[ ["Monthly invoice revenue (Accounting)", baseline.assumptions.monthly_revenue], ["Monthly salary expenses", baseline.assumptions.monthly_salaries || 0], ["Monthly operating costs excl. salaries", baseline.assumptions.monthly_expenses], ["Customer outstanding", baseline.assumptions.receivables], ["Supplier outstanding", baseline.assumptions.payables], ["Known loan debt incl. personal interest", baseline.total_known_debt]
        ].map(([label, value]) => <article className="metric-card" key={String(label)}><div className="metric-label">{label}</div><div className="metric-value">{money(Number(value))}</div></article>)}</div>
        {baseline.accounting_margin && <p className="small muted">Historical margin source: Accounting → Margin by Period · {baseline.accounting_margin.margin_pct === null ? "No costed revenue; enter a margin assumption" : `${baseline.accounting_margin.margin_pct.toFixed(2)}% weighted margin`} · {baseline.accounting_margin.incomplete_deals} deals missing costs · ₹{Number(baseline.accounting_margin.unallocated_cost).toLocaleString("en-IN")} unallocated costs.</p>}
        <details className="projection-details"><summary>Data sources, statement dates &amp; planning assumptions</summary><p className="small muted">{baseline.source}</p><ul>{baseline.warnings.map((warning, i) => <li key={i}>{warning}</li>)}</ul>{baseline.accounts.map((account, i) => <p className="small" key={i}>{account.bank_name} {account.account_number_masked} · Latest statement balance: {account.balance_date || "Unavailable"}</p>)}</details>
      </section>
      {history && <ProjectionHistoricalAssumptions history={history} scheduledDebt={!!analysis?.debt_schedule} />}
      <section className="panel">
        <div className="panel-header"><div><h2>Describe your scenario</h2><p className="muted">Your first scenario is ready. Adjust the assumptions or add your own business goal.</p></div><label className="small">Saved scenarios <select aria-label="Saved scenarios" value={selectedId} onChange={e => e.target.value ? loadScenario(e.target.value) : newScenario()} disabled={busy}><option value="">New scenario</option>{saved.map(s => <option key={s.id} value={s.id}>{s.scenario_name} · {new Date(s.created_at).toLocaleDateString("en-IN")}</option>)}</select></label></div>
        {datedSnapshot && <p className="small muted">This saved result retains its dated repayment ledger. Use Add scenario for a separate set of assumptions; the saved schedule result stays available here.</p>}
        <form onSubmit={run}>
          <fieldset className="projection-fieldset" disabled={busy || !inputs || datedSnapshot || baseline.model_version !== 2}>
            <div className="form-grid"><label className="full">Scenario name<input required maxLength={150} value={name} onChange={e => { setName(e.target.value); invalidate(); }} /></label><label className="full">What do you want to achieve?<textarea required minLength={5} maxLength={6000} rows={5} value={prompt} placeholder="For example: Become profitable in 6 months while protecting a ₹10 lakh cash reserve. What sales, margins and cost changes are needed?" onChange={e => { setPrompt(e.target.value); invalidate(); }} /></label></div>
            <p className="small muted">The written goal guides AI recommendations. The numbers below drive the calculation. Vendor OD stays separate from the salary/operating survival reserve. Institutional principal payments affect cash only; accrued interest affects profit. AI suggestions are shown separately so you can review them before applying.</p>
            <details className="projection-details" open><summary>Edit financial assumptions</summary><div className="form-grid projection-inputs">{inputs && assumptionFields.filter(field => field.key !== "bank_balance").map(field => <label key={field.key}>{field.label}<input type="number" required min={field.min} max={field.max} step={field.step || "any"} value={inputs[field.key]} onChange={e => { setInputs({ ...inputs, [field.key]: e.target.value }); invalidate(); }} /><span className="projection-hint">{field.hint}</span></label>)}</div></details>
            <div className="button-row"><button className="btn primary" type="submit"><Sparkles size={16} /> Analyze &amp; save scenario</button></div>
          </fieldset>
        </form>
        {busy && <p role="status" className="button-row"><Loader2 className="projection-spinner" size={16} /> Working on your financial scenario…</p>}
      </section>
    </>}
    {analysis && p && <>
      <section className="panel"><div className="panel-header"><div><h2 id="scenario-outlook-heading" tabIndex={-1}>{tab === "outlooks" ? viewedScenario?.scenario_name : "Your scenario outlook"}</h2><p className="muted">{tab === "outlooks" && <>Saved outlook · {viewedScenario && new Date(viewedScenario.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} · </>}Source snapshot: {analysis.baseline.as_of} · Bank cash {money(analysis.assumptions.bank_balance)} as of {analysis.cash_balance?.balance_date || "date not recorded"} · Before any new equity · {analysis.assumptions.months}-month horizon</p></div>{!hasSaved && <button className="btn secondary" onClick={retrySave} disabled={busy}><Save size={15} /> Save result</button>}</div><Metrics projection={p} months={analysis.assumptions.months} extension={analysis.runway_extension} />
        <div className="projection-targets"><p><strong>Monthly break-even revenue:</strong> {p.breakeven_revenue === null ? "Not achievable at a non-positive gross margin with these costs" : money(p.breakeven_revenue)}. Revenue above this level produces a pre-tax profit at the entered margin and fixed costs.</p><p><strong>Break-even margin at starting revenue:</strong> {p.required_margin_pct === null ? "Requires positive revenue" : `${p.required_margin_pct.toFixed(1)}%${p.required_margin_pct > 100 ? " — exceeds 100%; revenue or costs must also change" : ""}`}.</p><p className="small muted">{analysis.model_version === 2 ? "Additional funds = the sum of each segregated bucket’s peak shortfall against its own floor, after the vendor-only OD. Principal affects cash and debt, not profitability." : "Minimum equity = max(0, cash reserve − lowest opening or projected month-end cash). It assumes funds arrive now."} Collections of opening dues improve cash, not profit. Monthly profit excludes income tax, capex and loan principal; enter additional cash costs above. Runway is an estimate within the selected horizon, not a guarantee.</p></div>
      </section>
      <ProjectionWorkingCapital analysis={analysis} />
      {analysis.debt_schedule && <ProjectionDebtSchedule schedule={analysis.debt_schedule} />}
      {analysis.historical_sensitivities?.length ? <section className="panel"><h2>How assumptions change the outcome</h2><p className="muted">Sensitivity checks, not guaranteed forecasts. Debt amounts remain outstanding even if a slower repayment assumption reduces the funding gap.</p><div className="table-wrap"><table><thead><tr><th>Sensitivity case</th><th>Runway</th><th>Additional funding</th><th>First profitable month</th><th>Qualification</th></tr></thead><tbody>{analysis.historical_sensitivities.map(item => <tr key={item.name}><td>{item.name}</td><td>{item.projection.runway_months === null ? `At least ${item.assumptions.months} months` : `${item.projection.runway_months} months`}</td><td>{money(item.projection.minimum_equity_now)}</td><td>{item.projection.first_profitable_month ?? `Not within ${item.assumptions.months} months`}</td><td>{item.note}</td></tr>)}</tbody></table></div></section> : null}
      <section className="panel"><div className="panel-header"><div><h2>AI action plan</h2><p className="muted">Measures based on your goal, MacHanas data and the calculated scenario.</p></div><span className={`status-pill ${analysis.ai_status === "ready" ? "good" : "warn"}`}>{analysis.ai_status === "ready" ? "AI recommendations" : "Calculations only"}</span></div>
        {analysis.ai_status !== "ready" && <p role="status">{analysis.ai_error}</p>}
        {analysis.ai && <><div className="projection-actions">{analysis.ai.measures.map((m, i) => <article className="compact-row" key={i}><strong>{i + 1}. {m.action}</strong><p className="small muted">{m.owner} · {m.timing}</p><p>{m.impact}</p><p className="small muted">Tradeoff: {m.tradeoff}</p></article>)}</div>{analysis.ai.missing_data?.length > 0 && <details className="projection-details" open><summary>Information to confirm</summary><ul>{analysis.ai.missing_data.map((item, i) => <li key={i}>{item}</li>)}</ul></details>}</>}
      </section>
      {analysis.alternatives.length > 0 && <section className="panel"><h2>Possible paths to your goal</h2><p className="muted">Compare the observed baseline with improvement targets. The backend recalculates every result. Margin and expense changes apply from month 1 in this model; implementation delays will postpone profitability. Targets are not promised outcomes.</p><div className="table-wrap"><table><thead><tr><th>Path</th><th>Starting monthly revenue</th><th>Gross margin</th><th>Growth / month</th><th>Overhead / salary cuts</th><th>Salary + overhead after cuts</th><th>Profitable month</th><th>Runway</th><th>Equity now</th><th /></tr></thead><tbody><tr><td><strong>Recent average baseline</strong></td><td>{money(analysis.assumptions.monthly_revenue)}</td><td>{analysis.assumptions.margin_pct.toFixed(2)}%</td><td>{analysis.assumptions.revenue_growth_pct}%</td><td>{analysis.assumptions.expense_reduction_pct}% / {analysis.assumptions.salary_reduction_pct || 0}%</td><td>{money((analysis.assumptions.monthly_salaries || 0) * (1-(analysis.assumptions.salary_reduction_pct || 0)/100) + analysis.assumptions.monthly_expenses * (1-analysis.assumptions.expense_reduction_pct/100))}</td><td>{p.first_profitable_month ?? "Not within horizon"}</td><td>{p.runway_months === null ? `≥ ${analysis.assumptions.months} months` : `${p.runway_months} months`}</td><td>{money(p.minimum_equity_now)}</td><td>Observed averages</td></tr>{analysis.alternatives.map((alt, i) => <tr key={i}><td><strong>{alt.name}</strong><p className="small muted">{alt.rationale}</p></td><td>{money(alt.assumptions.monthly_revenue)}</td><td>{alt.assumptions.margin_pct}%</td><td>{alt.assumptions.revenue_growth_pct}%</td><td>{alt.assumptions.expense_reduction_pct}% / {alt.assumptions.salary_reduction_pct || 0}%</td><td>{money((alt.assumptions.monthly_salaries || 0) * (1-(alt.assumptions.salary_reduction_pct || 0)/100) + alt.assumptions.monthly_expenses * (1-alt.assumptions.expense_reduction_pct/100))}</td><td>{alt.projection.first_profitable_month ?? "Beyond horizon"}</td><td>{alt.projection.runway_months === null ? `≥ ${alt.assumptions.months} months` : `${alt.projection.runway_months} months`}</td><td>{money(alt.projection.minimum_equity_now)}</td><td><button className="btn secondary" disabled={busy} onClick={() => { setInputs(strings(alt.assumptions)); setBalanceDate(analysis.cash_balance?.balance_date || baselineDate(analysis.baseline)); if (tab === "outlooks") setPrompt(viewedScenario?.assumptions.prompt || ""); setName(`${(tab === "outlooks" ? viewedScenario?.scenario_name || name : name).slice(0, 100)} — ${alt.name.slice(0, 40)}`); setScenarioKey(crypto.randomUUID()); setDatedSnapshot(false); setTab("edit"); setSelectedId(""); invalidate(); setStatus("Alternative assumptions applied. Review them and run analysis to save as a new scenario."); }}>Use this path</button></td></tr>)}</tbody></table></div></section>}
      <section className="panel"><h2>Month-by-month projection</h2><p className="muted">{analysis.debt_schedule ? `Monthly periods run from ${analysis.debt_schedule.start_date}, immediately after the saved cash date; actual dated debt cash replaces the historic average.` : "Month 1 is the next planning month."} Cash shown before extra survival funding or equity; the configured vendor OD is included in v2. Negative balances identify unfunded gaps. Principal never reduces operating profit or pre-tax profit.</p><div className="table-wrap"><table><thead><tr><th>Month</th><th>Revenue</th><th>Salary</th><th>Operating costs</th><th>Operating profit / margin</th><th>Accrued interest</th><th>Pre-tax profit</th><th>Opening dues collected</th><th>Opening suppliers paid</th><th>Loan principal paid</th><th>Net cash flow</th><th>Closing bank cash</th></tr></thead><tbody>{p.rows.map(row => <tr key={row.month}><td>{row.month}{row.period_start && <div className="small muted">{row.period_start} to {row.period_end}</div>}</td><td>{money(row.revenue)}</td><td>{row.salary === undefined ? "Included in combined expenses" : money(row.salary)}</td><td>{row.operating_expenses === undefined ? "—" : money(row.operating_expenses)}</td><td>{row.operating_profit === undefined ? "—" : <>{money(row.operating_profit)}<div className="small muted">{row.revenue ? `${(row.operating_profit / row.revenue * 100).toFixed(1)}%` : "No revenue"}</div></>}</td><td>{row.interest_expense === undefined ? "—" : money(row.interest_expense)}</td><td className={row.profit < 0 ? "projection-negative" : "projection-positive"}>{money(row.profit)}</td><td>{money(row.opening_receivable_collections)}</td><td>{money(row.opening_payable_payments)}</td><td>{money(row.principal)}</td><td>{money(row.cash_flow)}</td><td className={row.closing_cash < 0 ? "projection-negative" : "projection-positive"}>{money(row.closing_cash)}</td></tr>)}</tbody></table></div></section>
    </>}
    </div>
  </InternalShell>;
}
