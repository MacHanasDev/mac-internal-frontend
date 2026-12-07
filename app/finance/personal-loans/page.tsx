"use client";

import { type FormEvent, useEffect, useState } from "react";
import { Pencil, Plus, RefreshCw, Save, X } from "lucide-react";
import InternalShell from "@/components/InternalShell";
import { createFounderLoan, getProfile, listFounderLoans, updateFounderLoanRate, type UserProfile } from "@/lib/api";

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const money = (amount: number) => currency.format(amount);
const DEFAULT_ANNUAL_RATE = 7;
const financeAccess = (user: UserProfile) => [user.role, ...(user.roles || [])]
  .some((role) => ["SUPERADMIN", "FIN_ACCOUNTS"].includes(String(role || "").trim().toUpperCase().replace(/-/g, "_")));

export default function PersonalLoansPage() {
  const [user, setUser] = useState<UserProfile>();
  const [register, setRegister] = useState<Awaited<ReturnType<typeof listFounderLoans>>>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editingRateId, setEditingRateId] = useState<string>();
  const [creditId, setCreditId] = useState("");
  const selected = register?.available_credits.find((credit) => credit.bank_transaction_id === creditId);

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
      const saved = await updateFounderLoanRate(id, rate);
      setRegister((current) => current && ({
        ...current,
        items: current.items.map((loan) => loan.id === id ? { ...loan, ...saved } : loan)
      }));
      setEditingRateId(undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the annual rate.");
    } finally {
      setBusy(false);
    }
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
      {!register && !error && <p>Loading personal loans...</p>}
      {register && <section className="metrics-grid">
        <article className="metric-card"><div className="metric-label">Total Personal Loan Funding Received</div>
          <div className="metric-value">{money(register.items.reduce((sum, loan) => sum + loan.amount, 0))}</div></article>
        <article className="metric-card"><div className="metric-label">Recorded Loans</div><div className="metric-value">{register.items.length}</div></article>
      </section>}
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
          <thead><tr><th>Lender Name</th><th>Date Received</th><th>Principal Received</th><th>Annual Rate</th><th>Bank Credit</th><th>Notes</th></tr></thead>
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
          </tr>)}</tbody>
        </table></div>}
      </section>}
    </InternalShell>
  );
}
