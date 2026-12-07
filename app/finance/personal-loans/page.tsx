"use client";

import { type FormEvent, useEffect, useState } from "react";
import { Link2, Pencil, Plus, RefreshCw, Save, Unlink, X } from "lucide-react";
import InternalShell from "@/components/InternalShell";
import {
  createFounderLoan, getProfile, linkFounderLoanRepayment, listFounderLoanRepaymentCandidates,
  listFounderLoans, unlinkFounderLoanRepayment, updateFounderLoanRate,
  type FounderLoan, type FounderLoanRepaymentCandidate, type FounderRepaymentAllocation, type UserProfile
} from "@/lib/api";

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const money = (amount: number) => currency.format(amount);
const paise = (amount: number | string) => Math.round(Number(amount) * 100);
const validAmount = (amount: string) => /^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(amount) &&
  Number.isSafeInteger(paise(amount));
const balanceMoney = (amount: number | null) => amount === null ? "Rate pending" : money(amount);
const DEFAULT_ANNUAL_RATE = 7;
const financeAccess = (user: UserProfile) => [user.role, ...(user.roles || [])]
  .some((role) => ["SUPERADMIN", "FIN_ACCOUNTS"].includes(String(role || "").trim().toUpperCase().replace(/-/g, "_")));

export default function PersonalLoansPage() {
  const [user, setUser] = useState<UserProfile>();
  const [register, setRegister] = useState<Awaited<ReturnType<typeof listFounderLoans>>>();
  const [error, setError] = useState("");
  const [repaymentError, setRepaymentError] = useState("");
  const [repaymentStatus, setRepaymentStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editingRateId, setEditingRateId] = useState<string>();
  const [creditId, setCreditId] = useState("");
  const [repaymentLoanId, setRepaymentLoanId] = useState<string>();
  const [debits, setDebits] = useState<FounderLoanRepaymentCandidate[]>([]);
  const [debitId, setDebitId] = useState("");
  const [allocations, setAllocations] = useState<FounderRepaymentAllocation[]>([]);
  const selected = register?.available_credits.find((credit) => credit.bank_transaction_id === creditId);
  const repaymentLoan = register?.items.find((loan) => loan.id === repaymentLoanId);
  const debit = debits.find((item) => item.transaction_id === debitId);
  const allocated = allocations.reduce((sum, row) => sum + paise(row.principal_amount) + paise(row.interest_amount), 0);
  const unallocated = debit ? paise(debit.amount) - allocated : 0;
  const eligibleLoans = register?.items.filter((loan) => debit && loan.received_on <= debit.paid_on) ?? [];
  const availableLoans = eligibleLoans.filter((loan) => !allocations.some((row) => row.loan_id === loan.id));
  const nextLoan = availableLoans.find((loan) => loan.lender === repaymentLoan?.lender && loan.principal_outstanding > 0) ??
    availableLoans.find((loan) => loan.lender === repaymentLoan?.lender);
  const interestOnly = debit?.cashflow_group === "LOAN_INTEREST";
  const principalAllocated = allocations.reduce((total, row) => total + paise(row.principal_amount), 0);
  let allocationIssue = !debit ? "Select a bank debit." : "";
  if (debit) {
    for (const [index, row] of allocations.entries()) {
      const loan = eligibleLoans.find((item) => item.id === row.loan_id);
      const label = `Allocation ${index + 1}`;
      if (!loan) allocationIssue = `${label}: Select the loan this payment applies to.`;
      else if (!validAmount(row.principal_amount) || !validAmount(row.interest_amount))
        allocationIssue = `${label}: Enter non-negative amounts with at most two decimal places. Use 0 for an unused field.`;
      else if (interestOnly && paise(row.principal_amount) > 0)
        allocationIssue = `${label}: This bank debit is classified as interest only. Principal must be zero.`;
      else if (paise(row.principal_amount) > paise(loan.principal_outstanding))
        allocationIssue = `${label}: Principal exceeds the ${money(loan.principal_outstanding)} outstanding on this loan.`;
      else if (paise(row.principal_amount) + paise(row.interest_amount) === 0)
        allocationIssue = `${label}: Enter a principal or interest amount, or remove the unused row.`;
      if (allocationIssue) break;
    }
    if (!allocationIssue && unallocated > 0) {
      const nextStep = availableLoans.length && !interestOnly
        ? " Use Add Allocation if the balance repaid another loan."
        : "";
      allocationIssue = `Allocate the remaining ${money(unallocated / 100)} before linking this debit.${nextStep}`;
    }
    if (!allocationIssue && unallocated < 0)
      allocationIssue = `Reduce the allocations by ${money(-unallocated / 100)} to match the debit.`;
  }

  function updateAllocation(index: number, values: Partial<FounderRepaymentAllocation>) {
    setRepaymentError("");
    setAllocations((rows) => rows.map((row, i) => i === index ? { ...row, ...values } : row));
  }

  useEffect(() => {
    let active = true;
    getProfile().then(async (profile) => {
      if (!active) return;
      setUser(profile);
      if (financeAccess(profile)) {
        const result = await listFounderLoans();
        if (active) setRegister(result);
      }
    }).catch((err: Error) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, []);

  async function refreshRegister() {
    setRefreshing(true);
    setBusy(true);
    setError("");
    try {
      const latest = await listFounderLoans();
      setRegister(latest);
      setCreditId((current) => latest.available_credits.some((credit) => credit.bank_transaction_id === current) ? current : "");
      if (repaymentLoanId) await loadDebits(repaymentLoanId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not refresh personal loans.");
    } finally {
      setRefreshing(false);
      setBusy(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !selected) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await createFounderLoan({
        lender: String(form.get("lender") ?? ""),
        bank_transaction_id: selected.bank_transaction_id,
        annual_interest_rate: String(form.get("annual_interest_rate") ?? ""),
        notes: String(form.get("notes") ?? ""),
      });
      setAdding(false);
      setCreditId("");
      setRegister(await listFounderLoans());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the personal loan.");
    } finally {
      setBusy(false);
    }
  }

  async function saveRate(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    if (busy) return;
    const rate = String(new FormData(event.currentTarget).get("annual_interest_rate") ?? "");
    setBusy(true);
    setError("");
    try {
      await updateFounderLoanRate(id, rate);
      setEditingRateId(undefined);
      setRegister(await listFounderLoans());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the annual rate.");
    } finally {
      setBusy(false);
    }
  }

  async function loadDebits(id: string) {
    setDebitId("");
    setAllocations([]);
    setDebits([]);
    setDebits((await listFounderLoanRepaymentCandidates(id)).items);
  }

  async function openRepayment(id: string) {
    setRepaymentLoanId(id);
    setRepaymentError("");
    setRepaymentStatus("");
    setBusy(true);
    setError("");
    try {
      await loadDebits(id);
    } catch (err) {
      setRepaymentError(err instanceof Error ? err.message : "Could not load loan debits.");
    } finally {
      setBusy(false);
    }
  }

  async function changeRepayment(action: () => Promise<unknown>, linkedPrincipal?: number) {
    setBusy(true);
    setError("");
    setRepaymentError("");
    setRepaymentStatus("");
    try {
      await action();
    } catch (err) {
      (linkedPrincipal === undefined ? setError : setRepaymentError)(
        linkedPrincipal === undefined
          ? (err instanceof Error ? err.message : "Could not update the repayment.")
          : `Could not link debit. ${err instanceof Error ? err.message : "Please try again."}`,
      );
      setBusy(false);
      return;
    }
    setRepaymentLoanId(undefined);
    try {
      setRegister(await listFounderLoans());
      setRepaymentStatus(linkedPrincipal === undefined ? "Debit unlinked." :
        `Repayment linked. ${money(linkedPrincipal / 100)} recorded as principal repaid.`);
    } catch {
      setError("Repayment updated, but the register could not reload. Select Refresh to see the updated balances.");
    } finally {
      setBusy(false);
    }
  }

  const lenderLoans = new Map<string, FounderLoan[]>();
  for (const loan of register?.items ?? []) {
    const key = loan.lender.trim().toLowerCase();
    const group = lenderLoans.get(key) ?? [];
    group.push(loan);
    lenderLoans.set(key, group);
  }

  if (!user) return <main className="main">{error ? <div role="alert">{error} <a href="/login">Sign in</a></div> : "Loading personal loans..."}</main>;
  if (!financeAccess(user)) return <InternalShell user={user} active="personal-loans"><h1>Financial access restricted</h1></InternalShell>;

  return (
    <InternalShell user={user} active="personal-loans">
      <header className="topbar">
        <div><a href="/finance" className="eyebrow">Financial Cockpit</a><h1>Personal Loans</h1><p className="muted">Working-capital loans from individual lenders</p></div>
        <div className="toolbar">
        <button className="btn secondary" type="button" disabled={busy || (!register && !error)} onClick={() => void refreshRegister()}>
          <RefreshCw size={16} /> {refreshing ? "Refreshing..." : "Refresh"}
        </button>
        <button className="btn primary" type="button" disabled={busy || !register?.available_credits.length}
          onClick={() => setAdding(!adding)}>
          {adding ? <X size={16} /> : <Plus size={16} />} {adding ? "Cancel" : "Add Personal Loan"}
        </button>
        </div>
      </header>
      {error && <div className="banner error" role="alert">{error}</div>}
      <div role="status">{repaymentStatus}</div>
      {!register && !error && <p>Loading personal loans...</p>}
      {register && <section className="metrics-grid">
        <article className="metric-card"><div className="metric-label">Total Personal Loan Funding Received</div>
          <div className="metric-value">{money(register.items.reduce((sum, loan) => sum + loan.amount, 0))}</div></article>
        <article className="metric-card"><div className="metric-label">Outstanding Principal</div>
          <div className="metric-value">{money(register.items.reduce((sum, loan) => sum + paise(loan.principal_outstanding), 0) / 100)}</div></article>
        <article className="metric-card"><div className="metric-label">Recorded Loans</div><div className="metric-value">{register.items.length}</div></article>
      </section>}
      {register?.items.length ? <section className="panel">
        <h2>Lender Balances</h2>
        <p className="muted">As of {register.as_of}. Simple interest on outstanding principal, using actual days / 365.</p>
        <div className="table-wrap"><table>
          <thead><tr><th>Lender Name</th><th>Principal Repaid</th><th>Interest Accrued</th><th>Interest Paid</th><th>Principal Outstanding</th><th>Interest Outstanding</th><th>Total Outstanding</th></tr></thead>
          <tbody>{[...lenderLoans.entries()].map(([key, loans]) => {
            const sum = (field: "principal_repaid" | "interest_accrued" | "interest_paid" | "principal_outstanding" | "interest_outstanding" | "total_outstanding") =>
              loans.reduce((total, loan) => total + (loan[field] ?? 0), 0);
            const pending = loans.some((loan) => loan.interest_accrued === null);
            return <tr key={key}>
              <td>{loans[0].lender}</td><td>{money(sum("principal_repaid"))}</td>
              <td>{balanceMoney(pending ? null : sum("interest_accrued"))}</td><td>{money(sum("interest_paid"))}</td>
              <td>{money(sum("principal_outstanding"))}</td><td>{balanceMoney(pending ? null : sum("interest_outstanding"))}</td>
              <td><strong>{balanceMoney(pending ? null : sum("total_outstanding"))}</strong></td>
            </tr>;
          })}</tbody>
        </table></div>
      </section> : null}
      {adding && register && <form className="panel" onSubmit={save}>
        <h2>Add Personal Loan</h2>
        <div className="form-grid">
          <label className="full">Loan Inflow<select value={creditId} onChange={(event) => setCreditId(event.target.value)} required>
            <option value="">Select a bank credit</option>
            {register.available_credits.map((credit) => <option key={credit.bank_transaction_id} value={credit.bank_transaction_id}>
              {credit.received_on} · {money(credit.amount)} · {credit.description}</option>)}
          </select></label>
          <label>Lender Name<input name="lender" maxLength={160} required /></label>
          <label>Annual Interest Rate (%)<input name="annual_interest_rate" type="number" min="0" max="100" step="0.0001" defaultValue={DEFAULT_ANNUAL_RATE} required /></label>
          <label className="full">Notes<textarea name="notes" maxLength={1000} /></label>
        </div>
        <button className="btn primary" type="submit" disabled={busy || !selected}>Save Loan</button>
      </form>}
      {register && <section className="panel">
        <h2>Personal Loan Register</h2>
        {!register.items.length ? <p>No personal loans recorded.</p> : <div className="table-wrap"><table>
          <thead><tr><th>Lender Name</th><th>Date Received</th><th>Principal Received</th><th>Annual Rate</th><th>Bank Credit</th><th>Notes</th><th>Repayment</th></tr></thead>
          <tbody>{register.items.map((loan) => <tr key={loan.id}>
            <td><strong>{loan.lender}</strong></td><td>{loan.received_on}</td><td>{money(loan.amount)}</td>
            <td>{editingRateId === loan.id ? (
              <form className="button-row" onSubmit={(event) => void saveRate(event, loan.id)}>
                <input name="annual_interest_rate" aria-label={`Annual interest rate (%) for ${loan.lender}`}
                  type="number" min="0" max="100" step="0.0001" required
                  defaultValue={loan.annual_interest_rate ?? DEFAULT_ANNUAL_RATE} />
                <button className="icon-btn" type="submit" aria-label="Save rate" title="Save rate" disabled={busy}><Save size={16} /></button>
                <button className="icon-btn" type="button" aria-label="Cancel edit" title="Cancel edit" disabled={busy}
                  onClick={() => setEditingRateId(undefined)}><X size={16} /></button>
              </form>
            ) : (
              <div className="button-row">
                <span>{loan.annual_interest_rate === null ? "Pending" : `${loan.annual_interest_rate}%`}</span>
                <button className="icon-btn" type="button" aria-label={`Edit rate for ${loan.lender}, ${loan.received_on}, ${money(loan.amount)}`}
                  title="Edit annual rate" disabled={busy} onClick={() => setEditingRateId(loan.id)}><Pencil size={16} /></button>
              </div>
            )}</td><td>{loan.description}</td><td>{loan.notes || "-"}</td>
            <td><button className="btn secondary" type="button" disabled={busy} onClick={() => void openRepayment(loan.id)}>
              <Link2 size={16} /> Link Repayment
            </button></td>
          </tr>)}</tbody>
        </table></div>}
      </section>}
      {repaymentLoan && <form className="panel" noValidate onSubmit={(event) => {
        event.preventDefault();
        if (busy) return;
        if (!debit || allocationIssue) {
          setRepaymentError(allocationIssue);
          return;
        }
        void changeRepayment(() => linkFounderLoanRepayment(repaymentLoan.id, debit.transaction_id, allocations), principalAllocated);
      }}>
        <h2>Link Repayment · {repaymentLoan.lender}</h2>
        <p className="muted">{repaymentLoan.received_on} · {money(repaymentLoan.amount)} original principal</p>
        <div className="form-grid">
          <label className="full">Bank Debit<select required value={debitId} disabled={busy} onChange={(event) => {
            const id = event.target.value;
            const next = debits.find((item) => item.transaction_id === id);
            setDebitId(id);
            setRepaymentError("");
            const interest = next?.cashflow_group === "LOAN_INTEREST" ? next.amount : next?.loan_emi_interest_amount ?? 0;
            setAllocations(next ? [{
              loan_id: repaymentLoan.id,
              principal_amount: (Math.max(0, Math.min(paise(repaymentLoan.principal_outstanding), paise(next.amount) - paise(interest))) / 100).toFixed(2),
              interest_amount: String(interest)
            }] : []);
          }}>
            <option value="">{busy ? "Loading..." : debits.length ? "Select a bank debit" : "No eligible loan debits"}</option>
            {debits.map((item) => <option key={item.transaction_id} value={item.transaction_id}>{item.paid_on} · {money(item.amount)} · {item.description}</option>)}
          </select></label>
        </div>
        {debit && <>
          <div className="table-wrap"><table>
            <thead><tr><th>Loan</th><th>Principal (INR)</th><th>Interest (INR)</th><th>Action</th></tr></thead>
            <tbody>{allocations.map((row, index) => {
              const loan = eligibleLoans.find((item) => item.id === row.loan_id);
              return <tr key={index}>
                <td><select aria-label={`Loan for allocation ${index + 1}`} value={row.loan_id}
                  disabled={busy || index === 0} onChange={(event) => updateAllocation(index, { loan_id: event.target.value })}>
                  {!row.loan_id && <option value="">Select a loan</option>}
                  {eligibleLoans.filter((item) => item.id === row.loan_id || !allocations.some((other) => other.loan_id === item.id)).map((item) =>
                    <option key={item.id} value={item.id}>{item.lender} · {item.received_on} · {money(item.principal_outstanding)} outstanding</option>)}
                </select></td>
                <td><input aria-label={`Principal for allocation ${index + 1}`} type="number" min="0" step="0.01" required
                  max={Math.min(debit.amount, loan?.principal_outstanding ?? 0)} readOnly={interestOnly} disabled={busy}
                  value={row.principal_amount} onChange={(event) => updateAllocation(index, { principal_amount: event.target.value })} /></td>
                <td><input aria-label={`Interest for allocation ${index + 1}`} type="number" min="0" max={debit.amount} step="0.01" required disabled={busy}
                  value={row.interest_amount} onChange={(event) => updateAllocation(index, { interest_amount: event.target.value })} /></td>
                <td>{index > 0 && <button className="icon-btn" type="button" aria-label="Remove allocation" title="Remove allocation" disabled={busy}
                  onClick={() => {
                    setRepaymentError("");
                    setAllocations((rows) => rows.filter((_, i) => i !== index));
                  }}><X size={16} /></button>}</td>
              </tr>;
            })}</tbody>
          </table></div>
          <div className="button-row">
            <button className="btn secondary" type="button" disabled={busy || !availableLoans.length || allocations.some((row) => !row.loan_id)} onClick={() => {
              const remaining = Math.max(0, unallocated);
              setRepaymentError("");
              setAllocations((rows) => [...rows, {
                loan_id: nextLoan?.id ?? "",
                principal_amount: (!nextLoan || interestOnly ? 0 : Math.min(remaining, paise(nextLoan.principal_outstanding)) / 100).toFixed(2),
                interest_amount: (nextLoan && interestOnly ? remaining / 100 : 0).toFixed(2),
              }]);
            }}><Plus size={16} /> Add Allocation</button>
          </div>
          <p><output aria-live="polite">
            Draft principal: {money(principalAllocated / 100)} · {money(allocated / 100)} of {money(debit.amount)} allocated
            {unallocated !== 0 ? ` · ${money(Math.abs(unallocated) / 100)} ${unallocated < 0 ? "over the debit" : "remaining"}` :
              allocationIssue ? " · Check allocations" : " · Ready to link"}
          </output></p>
        </>}
        {repaymentError && <div className="banner error" role="alert">{repaymentError}</div>}
        <div className="button-row">
          <button className="btn primary" type="submit" disabled={busy}>Link Debit</button>
          <button className="btn secondary" type="button" disabled={busy} onClick={() => setRepaymentLoanId(undefined)}>Cancel</button>
        </div>
      </form>}
      {register?.items.some((loan) => loan.repayments.length > 0) && <section className="panel">
        <h2>Linked Repayments</h2>
        <div className="table-wrap"><table>
          <thead><tr><th>Lender / Loan Date</th><th>Paid On</th><th>Bank Debit</th><th>Principal</th><th>Interest</th><th>Action</th></tr></thead>
          <tbody>{register.items.flatMap((loan) => loan.repayments.map((payment) => <tr key={`${loan.id}-${payment.transaction_id}`}>
            <td>{loan.lender} · {loan.received_on}</td><td>{payment.paid_on}</td><td>{payment.description}</td>
            <td>{money(payment.principal_amount)}</td><td>{money(payment.interest_amount)}</td>
            <td><button className="btn secondary" type="button" disabled={busy}
              onClick={() => void changeRepayment(() => unlinkFounderLoanRepayment(loan.id, payment.transaction_id))}>
              <Unlink size={16} /> Unlink Debit
            </button></td>
          </tr>))}</tbody>
        </table></div>
      </section>}
    </InternalShell>
  );
}
