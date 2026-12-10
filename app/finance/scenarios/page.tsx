"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Loader2, RefreshCw, Save, Sparkles } from "lucide-react";
import InternalShell from "@/components/InternalShell";
import CustomerOutstandingCard from "@/components/CustomerOutstandingCard";
import PlanningOverview from "@/components/PlanningOverview";
import PlanningLevers from "@/components/PlanningLevers";
import ProjectionScenarioDialog from "@/components/ProjectionScenarioDialog";
import { calculatePlanning, deleteProjectionScenario, getCurrentPlanning, getProfile, listProjectionScenarios, loadPlanning, renameProjectionScenario, restoreProjectionScenario, reviewPlanning, savePlanning, type UserProfile } from "@/lib/api";
import { latestProjectionOutlooks, projectionScenarioKey, type ProjectionAnalysis, type SavedProjectionScenario } from "@/lib/finance-projections";
import { parsePlanningInputs, planningDate, planningFields, planningInputs, planningMoney as money, planningValues, samePlanningValues, type PlanningKey, type PlanningReview, type PlanningSnapshot } from "@/lib/finance-planning";

const access=(u:UserProfile)=>[u.role,...(u.roles||[])].some(r=>["SUPERADMIN","FIN_ACCOUNTS"].includes(String(r||"").trim().toUpperCase().replace(/-/g,"_")));
const errorText=(error:unknown)=>error instanceof Error?error.message:"The financial outlook could not be updated.";
const currentError=(error:unknown)=>errorText(error)==="Not Found"?"Restart the backend to activate the simplified planner, then choose Refresh current data. Your earlier saved outlooks are preserved.":errorText(error);
const tabs=[{id:"current",label:"Current scenario"},{id:"whatif",label:"What if"}] as const;

export default function ScenariosPage() {
 const [user,setUser]=useState<UserProfile>();
 const [current,setCurrent]=useState<PlanningSnapshot>();
 const [source,setSource]=useState<PlanningSnapshot>();
 const [outcome,setOutcome]=useState<ProjectionAnalysis>();
 const [inputs,setInputs]=useState<Record<PlanningKey,string>>();
 const [review,setReview]=useState<PlanningReview|null>(null);
 const [appliedReview,setAppliedReview]=useState(false);
 const [saved,setSaved]=useState<SavedProjectionScenario[]>([]);
 const [selectedId,setSelectedId]=useState("");
 const [scenarioKey,setScenarioKey]=useState("");
 const [name,setName]=useState("My what-if");
 const [savedSignature,setSavedSignature]=useState("");
 const [savedReviewAt,setSavedReviewAt]=useState("");
 const [tab,setTab]=useState<"current"|"whatif">("current");
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [retry,setRetry]=useState(0);
 const [error,setError]=useState("");
 const [calculationError,setCalculationError]=useState("");
 const [status,setStatus]=useState("");
 const [management,setManagement]=useState<{action:"rename"|"delete";scenario:SavedProjectionScenario}>();
 const [managementError,setManagementError]=useState("");
 const [deleted,setDeleted]=useState<{id:string;name:string}>();
 const revision=useRef(0);
 const reviewController=useRef<AbortController|null>(null);
 const parsed=useMemo(()=>inputs?parsePlanningInputs(inputs):{},[inputs]);
 const signature=parsed.values?JSON.stringify(parsed.values):"";
 const calculatedValues=outcome&&planningValues(outcome);
 const stale=!!parsed.values&&!!calculatedValues&&!samePlanningValues(parsed.values,calculatedValues);
 const savedRows=latestProjectionOutlooks(saved);
 const reviewStale=!!review&&!!parsed.values&&!samePlanningValues(parsed.values,appliedReview?review.recommended_values:review.reviewed_values);
 const dirty=!selectedId || savedSignature!==JSON.stringify({values:parsed.values,name}) || savedReviewAt!==(reviewStale?"":review?.reviewed_at||"");
 const blocked=busy||loading;

 function resetDraft(s:PlanningSnapshot) {
  revision.current++;reviewController.current?.abort();setSource(s);setInputs(planningInputs(s.values));setOutcome(s.current);
  setReview(null);setSavedReviewAt("");setAppliedReview(false);setSelectedId("");setScenarioKey(crypto.randomUUID());setName("My what-if");setSavedSignature("");setCalculationError("");
 }
 useEffect(()=>{
  let active=true;
  (async()=>{
   try {
    const profile=await getProfile();if(!active)return;setUser(profile);if(!access(profile))return;
    const results=await Promise.allSettled([getCurrentPlanning(),listProjectionScenarios()]);if(!active)return;
    if(results[0].status==="fulfilled") {setCurrent(results[0].value);resetDraft(results[0].value);}
    else setError(currentError(results[0].reason));
    if(results[1].status==="fulfilled") {
     setSaved(results[1].value.items);
     const requested=new URLSearchParams(window.location.search).get("scenario");
     const found=results[1].value.items.find(item=>item.id===requested&&item.assumptions.analysis?.planning_version===3);
     if(found) {
      const loaded=await loadPlanning(found.id);if(!active)return;
      setSource(loaded);setInputs(planningInputs(loaded.values));setOutcome(loaded.outcome);setReview(loaded.review||null);
      setAppliedReview(!!loaded.review&&samePlanningValues(loaded.values,loaded.review.recommended_values));setSavedReviewAt(loaded.review?.reviewed_at||"");
      setSelectedId(found.id);setScenarioKey(projectionScenarioKey(loaded.item));setName(loaded.item.scenario_name);
      setSavedSignature(JSON.stringify({values:loaded.values,name:loaded.item.scenario_name}));setTab("whatif");
      setStatus("Saved what-if reopened with its original data and results. AI was not called.");
     }
    }
    else {const message=errorText(results[1].reason);setError(previous=>`${previous} Saved what-ifs could not load: ${message}`.trim());}
   }catch(reason){if(active)setError(errorText(reason));}
   finally {if(active)setLoading(false);}
  })();return()=>{active=false;reviewController.current?.abort();};
  // One fresh source snapshot per opening; saved what-ifs retain their own snapshots.
 },[]);
 useEffect(()=>{
  if(!source||!parsed.values||!outcome||!stale||busy)return;
  let active=true;const controller=new AbortController();
  const timeout=window.setTimeout(async()=>{
   setCalculationError("");
   try {const result=await calculatePlanning(source.source_id,parsed.values!,controller.signal);if(active)setOutcome(result);}
   catch(reason){if(active)setCalculationError(errorText(reason));}
  },400);
  return()=>{active=false;controller.abort();window.clearTimeout(timeout);};
  // Stable serialized input values prevent outdated calculations replacing newer edits.
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[source?.source_id,signature,stale,busy,retry]);
 function change(key:PlanningKey,value:string) {
  revision.current++;reviewController.current?.abort();setInputs(previous=>previous?{...previous,[key]:value}:previous);setStatus("");setCalculationError("");
 }
 async function refresh() {
  setBusy(true);setError("");setStatus("");
  try {const fresh=await getCurrentPlanning();setCurrent(fresh);if(!source||(!selectedId&&parsed.values&&samePlanningValues(parsed.values,planningValues(source.current)))){resetDraft(fresh);setStatus("Current data refreshed. A new what-if now starts from these numbers.");}else{setStatus("Current data refreshed. Your what-if keeps its existing snapshot. Use Reset to current to start again from the new data.");}}
  catch(reason){setError(currentError(reason));}finally{setBusy(false);}
 }
 async function load(id:string) {
  const item=savedRows.find(r=>r.id===id);if(!item)return;
  setBusy(true);setError("");setStatus("");revision.current++;reviewController.current?.abort();
  try {
   if(item.assumptions.analysis?.planning_version!==3) {
    // Old five-month snapshots remain intact. Import their values as an unsaved six-month what-if.
    if(!current)throw new Error("Refresh current data first.");
    const old=item.assumptions.profitability_levers?.evaluation.preview||item.assumptions.analysis;
    if(!old)throw new Error("This older outlook has no saved financial results.");
    resetDraft(current);setInputs(planningInputs(planningValues(old)));setName(`${item.scenario_name} — revised`.slice(0,150));
    setStatus("Older outlook values copied into a new what-if using current data and the six-month reserve. The original saved outlook is unchanged.");
   } else {
    const loaded=await loadPlanning(id);setSource(loaded);setInputs(planningInputs(loaded.values));setOutcome(loaded.outcome);
    setReview(loaded.review||null);setAppliedReview(!!loaded.review&&samePlanningValues(loaded.values,loaded.review.recommended_values));setSavedReviewAt(loaded.review?.reviewed_at||"");
    setSelectedId(id);setScenarioKey(projectionScenarioKey(loaded.item));setName(loaded.item.scenario_name);
    setSavedSignature(JSON.stringify({values:loaded.values,name:loaded.item.scenario_name}));setCalculationError("");
    setStatus("Saved what-if reopened with its original data and results. AI was not called.");
   }
   setTab("whatif");window.history.replaceState(null,"",`?scenario=${encodeURIComponent(id)}`);
  }catch(reason){setError(errorText(reason));}finally{setBusy(false);}
 }
 async function save(copy=false) {
  if(!source||!parsed.values||stale||busy)return;
  if(!name.trim()){setError("Enter a name for this what-if.");return;}
  setBusy(true);setError("");
  try {
   const key=copy?crypto.randomUUID():scenarioKey||crypto.randomUUID();
   const result=await savePlanning(source.source_id,parsed.values,name.trim(),key,reviewStale?null:review);
   setSaved(previous=>[result.item,...previous]);setSelectedId(result.item.id);setScenarioKey(key);setName(result.item.scenario_name);
   setSavedSignature(JSON.stringify({values:parsed.values,name:result.item.scenario_name}));setSavedReviewAt(reviewStale?"":review?.reviewed_at||"");
   window.history.replaceState(null,"",`?scenario=${encodeURIComponent(result.item.id)}`);setStatus("What-if saved. Reopen it from Saved what-ifs without running AI.");
  }catch(reason){setError(errorText(reason));}finally{setBusy(false);}
 }
 async function aiReview() {
  if(!source||!parsed.values||stale)return;
  const version=revision.current;reviewController.current?.abort();const controller=new AbortController();reviewController.current=controller;
  setBusy(true);setError("");setStatus("");
  try {const result=await reviewPlanning(source.source_id,parsed.values,controller.signal);if(version===revision.current){setReview(result);setAppliedReview(false);setStatus("AI review ready. Review the proposed changes before applying them.");}}
  catch(reason){if(!controller.signal.aborted)setError(errorText(reason));}finally{setBusy(false);}
 }
 function applyReview() {
  if(!review||reviewStale||busy)return;
  revision.current++;setInputs(planningInputs(review.recommended_values));setOutcome(review.outcome);setAppliedReview(true);setStatus("AI changes applied to this what-if. Save it to keep these values; current business is unchanged.");
 }
 async function manage(updatedName:string) {
  if(!management)return;setBusy(true);setManagementError("");
  const item=management.scenario,key=projectionScenarioKey(item);
  try {
   if(management.action==="rename") {
    const result=await renameProjectionScenario(item.id,updatedName);setSaved(previous=>[...result.items,...previous.filter(r=>projectionScenarioKey(r)!==key)]);
    if(scenarioKey===key){setName(updatedName);setSavedSignature(previous=>previous?JSON.stringify({...JSON.parse(previous),name:updatedName}):previous);}
    setStatus("Saved what-if renamed.");
   }else{
    await deleteProjectionScenario(item.id);setSaved(previous=>previous.filter(r=>projectionScenarioKey(r)!==key));setDeleted({id:item.id,name:item.scenario_name});
    if(scenarioKey===key){setSelectedId("");setScenarioKey(crypto.randomUUID());setSavedSignature("");}
    setStatus("Saved what-if deleted. Your current inputs remain available.");
   }
   setManagement(undefined);
  }catch(reason){setManagementError(errorText(reason));}finally{setBusy(false);}
 }
 async function undo() {
  if(!deleted)return;setBusy(true);setError("");
  try {const result=await restoreProjectionScenario(deleted.id);setSaved(previous=>[...result.items,...previous.filter(r=>!result.items.some(item=>item.id===r.id))]);setDeleted(undefined);setStatus("Saved what-if restored.");}
  catch(reason){setError(errorText(reason));}finally{setBusy(false);}
 }
 if(!user)return <main className="main"><p role="status">{loading?"Loading financial planning…":error||"Please sign in to continue."}</p>{!loading&&<Link href="/login">Sign in</Link>}</main>;
 if(!access(user))return <InternalShell user={user} active="scenarios"><h1>Projections</h1><p>Finance access is required.</p></InternalShell>;
 const currentAnalysis=current?.current;
 const headerAssumptions=tab==="whatif"&&outcome?outcome.assumptions:currentAnalysis?.assumptions;
 return <InternalShell user={user} active="scenarios">
  <header className="topbar"><div><Link className="eyebrow" href="/finance">Financial Cockpit</Link><h1>Profit &amp; cash planning</h1><p className="muted">See where we are. Change the business. Know what to fund.</p></div><button type="button" className="btn secondary" disabled={blocked} onClick={refresh}><RefreshCw size={16}/> Refresh current data</button></header>
  {error&&<div className="banner error" role="alert">{error}</div>}{status&&<p className="banner ok" role="status">{status}</p>}
  {deleted&&<div className="banner projection-undo"><span>Deleted “{deleted.name}”.</span><button className="btn secondary" type="button" disabled={blocked} onClick={undo}>Undo delete</button></div>}
  {management&&<ProjectionScenarioDialog action={management.action} scenarioName={management.scenario.scenario_name} busy={busy} error={managementError} onClose={()=>setManagement(undefined)} onSubmit={manage}/>}
  {loading&&<p role="status" className="button-row"><Loader2 size={16} className="projection-spinner"/> Reading bank, Accounting and loan data…</p>}
  {currentAnalysis&&<div className="planning-bank-strip"><div><span>Current bank + available FD</span><strong>{money(currentAnalysis.assumptions.bank_balance)}</strong><small>Balance dated {planningDate(currentAnalysis.cash_balance?.balance_date)} · <Link href="/finance">Edit balance</Link></small></div><CustomerOutstandingCard summary={currentAnalysis.baseline.customer_outstanding} compact/><div><span>Opening operating reserve</span><strong>{headerAssumptions?.survival_initial_months} months</strong><small>Salary + overhead. Survival red line: {headerAssumptions?.survival_reserve_months} months.</small></div><div><span>Planning horizon</span><strong>{currentAnalysis.assumptions.months} months</strong><small>Forecast starts {planningDate(currentAnalysis.debt_schedule?.start_date)}.</small></div></div>}
  <div className="view-tabs planning-main-tabs" role="tablist" aria-label="Financial planning views">{tabs.map((item,index)=><button key={item.id} id={`planning-tab-${item.id}`} role="tab" type="button" className={`tab-button ${tab===item.id?"active":""}`} aria-selected={tab===item.id} aria-controls={`planning-panel-${item.id}`} tabIndex={tab===item.id?0:-1} onClick={()=>setTab(item.id)} onKeyDown={event=>{if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;event.preventDefault();const next=event.key==="Home"?0:event.key==="End"?1:(index+1)%2;setTab(tabs[next].id);document.getElementById(`planning-tab-${tabs[next].id}`)?.focus();}}>{item.label}</button>)}</div>
  <section role="tabpanel" id="planning-panel-current" aria-labelledby="planning-tab-current" hidden={tab!=="current"} tabIndex={0}>
   {currentAnalysis&&<>{currentAnalysis.bucket_policy_version!==2&&<p className="banner warn">Current scenario is using the earlier allocation. Restart the backend and refresh current data to use the fixed six-month opening reserve and five-month survival red line. Updated saved outlooks keep their own allocation.</p>}<div className="planning-section-heading"><div><h2>If we continue as we are</h2><p className="muted">Recent actual revenue, margin, salary and overhead; dated loan payments. No assumed growth or cost cuts.</p></div><button type="button" className="btn primary" disabled={blocked} onClick={()=>{resetDraft(current!);setTab("whatif");setStatus("");}}>Try changes in What if →</button></div><PlanningOverview analysis={currentAnalysis}/></>}
   {!loading&&!currentAnalysis&&<p className="panel">Current data could not load. Use Refresh current data to retry.</p>}
  </section>
  <section role="tabpanel" id="planning-panel-whatif" aria-labelledby="planning-tab-whatif" hidden={tab!=="whatif"} tabIndex={0}>
   {source&&inputs&&outcome&&<>
    <section className="panel planning-whatif-toolbar"><div><label htmlFor="planning-name">What-if name</label><input id="planning-name" maxLength={150} value={name} disabled={blocked} onChange={event=>setName(event.target.value)}/><p className="small muted">{selectedId&&!dirty?"Saved outlook":"Unsaved what-if"} · Bank balance {money(source.current.assumptions.bank_balance)} dated {planningDate(source.current.cash_balance?.balance_date)}{source.source_id!==current?.source_id?" · Uses its saved data snapshot":" · Based on current data"}.</p></div><div className="button-row"><button className="btn secondary" disabled={blocked||!current} type="button" onClick={()=>{resetDraft(current!);setStatus("Reset to current business. Saved what-ifs are unchanged.");}}>Reset to current</button><button className="btn secondary" disabled={blocked||stale||!!parsed.error} type="button" onClick={aiReview}><Sparkles size={16}/> AI review</button><button className="btn primary" disabled={blocked||stale||!!parsed.error||!dirty} type="button" onClick={()=>save()}><Save size={16}/> {selectedId?"Save changes":"Save what-if"}</button>{selectedId&&<button className="btn secondary" disabled={blocked||stale||!!parsed.error} type="button" onClick={()=>save(true)}>Save a copy</button>}</div></section>
    {source.current.bucket_policy_version!==2&&<p className="banner warn">This saved outlook uses an earlier cash allocation. Reset to current for the six-month opening reserve, remaining funds for working capital and five-month survival red line.</p>}
    {!outcome.collection_policy&&<p className="banner warn">This saved outlook uses earlier collection assumptions. Choose Reset to current to include the latest outstanding, 30-day opening collections and 60-day new sales.</p>}
    <details className="panel planning-saved"><summary>Saved what-ifs ({savedRows.length})</summary><p className="small muted">Reopen a saved result without AI. Older outlooks open as a new what-if using the six-month reserve.</p><div className="planning-saved-list">{savedRows.map(item=><article key={item.id}><button className="planning-saved-open" type="button" disabled={blocked} onClick={()=>load(item.id)}><strong>{item.scenario_name}</strong><span>{new Date(item.created_at).toLocaleString("en-IN")} · {item.assumptions.analysis?.planning_version===3?"Saved what-if":"Earlier outlook"}</span></button><button className="btn secondary" type="button" disabled={blocked} onClick={()=>{setManagement({action:"rename",scenario:item});setManagementError("");}}>Rename</button><button className="btn secondary" type="button" disabled={blocked} onClick={()=>{setManagement({action:"delete",scenario:item});setManagementError("");}}>Delete</button></article>)}</div></details>
    {review&&<section className={`panel planning-ai ${reviewStale?"planning-review-stale":""}`} aria-label="AI review"><div className="panel-header"><div><span className="eyebrow">AI review · You decide what to apply</span><h2>Check the assumptions before acting</h2></div><button className="btn primary" type="button" onClick={applyReview} disabled={blocked||reviewStale||appliedReview||!review.changes.length}>{appliedReview?"Changes applied":"Apply recommended changes"}</button></div><p>AI checked this what-if against recorded Accounting and bank history. Review the proposed values and conditions before applying them to this what-if.</p>{reviewStale&&<p className="banner warn">Inputs changed since this review. Run AI review again before applying its recommendations.</p>}
     <div className="planning-ai-changes">{review.changes.map(c=><article key={c.key}><span className="status-pill">{c.kind==="correction"?"Data-based correction":"Conditional target"}</span><strong>{planningFields.find(f=>f.key===c.key)?.label}: {planningFields.find(f=>f.key===c.key)?.unit==="₹"?money(review.reviewed_values[c.key]):`${review.reviewed_values[c.key]} ${planningFields.find(f=>f.key===c.key)?.unit}`} → {planningFields.find(f=>f.key===c.key)?.unit==="₹"?money(c.value):`${c.value} ${planningFields.find(f=>f.key===c.key)?.unit}`}</strong><p>{c.reason}</p></article>)}</div>
     {!!review.changes.length&&<p className="small">If applied: month-1 P&amp;L {money(review.outcome.projection.rows[0].profit)} · extra funds {money(review.outcome.projection.buckets!.additional_funding)} · profitability {review.outcome.projection.first_profitable_month==null?`not within ${review.outcome.assumptions.months} months`:`month ${review.outcome.projection.first_profitable_month}`}.</p>}
     {!!review.assumptions_to_confirm.length&&<details><summary>Assumptions to verify ({review.assumptions_to_confirm.length})</summary><ul>{review.assumptions_to_confirm.map((text,index)=><li key={index}>{text}</li>)}</ul></details>}
    </section>}
    {(busy||(stale&&!parsed.error&&!calculationError))&&<p role="status" className="button-row"><Loader2 size={16} className="projection-spinner"/>{busy?"Loading, saving or reviewing…":"Updating your what-if…"}</p>}
    {(parsed.error||calculationError)&&<p className="banner error" role="alert">{parsed.error||calculationError} Results below show the last valid calculation. {calculationError&&<button className="btn secondary" type="button" onClick={()=>setRetry(n=>n+1)}>Retry calculation</button>}</p>}
    <div className="planning-workspace"><PlanningLevers inputs={inputs} defaults={planningValues(source.current)} disabled={blocked} onChange={change}/><PlanningOverview analysis={outcome} reference={source.current} isWhatIf pending={stale||!!parsed.error}/></div>
   </>}
  </section>
 </InternalShell>;
}
