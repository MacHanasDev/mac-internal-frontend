"use client";

import { type FormEvent, useEffect, useState } from "react";
import { Download, ExternalLink, Link2, Plus, RefreshCw, Upload, X } from "lucide-react";
import InternalShell from "@/components/InternalShell";
import {
  createFinanceLoan, downloadFinanceLoanDocument, getProfile, linkFinanceLoanPayment,
  listFinanceLoans, listFinanceTransactions, unlinkFinanceLoanPayment, uploadFinanceLoanDocument,
  saveFinanceLoanSplit, dismissFinanceLoanReview,
  type FinanceLoan, type FinanceLoanDraft, type FinanceLoanReview, type FinanceTransaction, type UserProfile
} from "@/lib/api";

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const money = (amount: number) => currency.format(amount);
const financeAccess = (user: UserProfile) => [user.role, ...(user.roles || [])]
  .some((role) => ["SUPERADMIN", "FIN_ACCOUNTS"].includes(String(role || "").trim().toUpperCase().replace(/-/g, "_")));

export default function LoansPage() {
  const [user, setUser] = useState<UserProfile>();
  const [loans, setLoans] = useState<FinanceLoan[]>([]);
  const [reviews, setReviews] = useState<FinanceLoanReview[]>([]);
  const [drafts, setDrafts] = useState<FinanceLoanDraft[]>([]);
  const [draftLender, setDraftLender] = useState("");
  const [splitDraft, setSplitDraft] = useState<FinanceLoanDraft>();
  const [review, setReview] = useState<FinanceLoanReview>();
  const [reviewLoan, setReviewLoan] = useState("");
  const [splitLoan, setSplitLoan] = useState<FinanceLoan>();
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<"register" | "drafts">("register");
  const [paidDetail, setPaidDetail] = useState<"principal" | "interest">();
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<FinanceLoan>();
  const [candidates, setCandidates] = useState<FinanceTransaction[]>([]);
  const [transactionId, setTransactionId] = useState("");
  const candidate = candidates.find((item) => item.id === transactionId);

  async function refresh() {
    const register = await listFinanceLoans();
    setLoans(register.items);
    setReviews(register.reviews ?? []);
    setDrafts(register.schedule_drafts ?? []);
    setReady(true);
  }

  async function refreshRegister() {
    setRefreshing(true);
    setBusy(true);
    setError("");
    try {
      await refresh();
      setSelected(undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not refresh institutional loans.");
    } finally {
      setRefreshing(false);
      setBusy(false);
    }
  }

  useEffect(() => {
    getProfile().then(async (profile) => {
      setUser(profile);
      if (financeAccess(profile)) await refresh();
    }).catch((err: Error) => setError(err.message));
  }, []);

  async function mutate(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save loan changes.");
    } finally {
      setBusy(false);
    }
  }

  function addLoan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void mutate(async () => {
      await createFinanceLoan({
        lender: form.get("lender"), document_url: form.get("document_url") || null,
        repayment_type: form.get("repayment_type"), opening_date: form.get("opening_date"),
        annual_interest_rate: form.get("annual_interest_rate") || null,
        opening_principal: form.get("opening_principal"), prepaid_interest: form.get("prepaid_interest") || "0",
        upfront_fees: form.get("upfront_fees") || "0"
      });
      setEditing(false);
    });
  }

  async function chooseLoan(loan: FinanceLoan) {
    setSelected(loan);
    setCandidates([]);
    setTransactionId("");
    setError("");
    setBusy(true);
    try {
      const groups = loan.repayment_type === "PRINCIPAL_ONLY" ? ["LOAN_REPAYMENT"] : ["LOAN_EMI", "LOAN_REPAYMENT", "LOAN_INTEREST"];
      const result = await Promise.all(groups.map((group) =>
        listFinanceTransactions(`?direction=DR&cashflow_group=${group}&from=${loan.opening_date}&limit=500`)
      ));
      const linked = new Set(loans.flatMap((item) => item.payments.map((payment) => payment.transaction_id)));
      setCandidates(result.flatMap(({ items }) => items).filter((item) => !linked.has(item.id)
        && (!loan.review_note || item.transaction_date.slice(0, 10) > loan.opening_date))
        .sort((a, b) => b.transaction_date.localeCompare(a.transaction_date)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load bank debits.");
    } finally {
      setBusy(false);
    }
  }

  function attach(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    void mutate(async () => {
      const file = data.get("file");
      if (file instanceof File && file.size > 4 * 1024 * 1024) throw new Error("PDF exceeds 4 MB. Use a Drive link for larger files.");
      await uploadFinanceLoanDocument(id, data);
      form.reset();
    });
  }

  async function download(id: string, filename: string) {
    setError("");
    try {
      const url = URL.createObjectURL(await downloadFinanceLoanDocument(id));
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not download document.");
    }
  }

  if (!user) return <main className="main">{error ? <div role="alert">{error} <a href="/login">Sign in</a></div> : "Loading loans..."}</main>;
  if (!financeAccess(user)) return <InternalShell user={user} active="loans"><h1>Financial access restricted</h1></InternalShell>;

  const totals = [
    ["Total Loan Availed", loans.reduce((sum, loan) => sum + loan.opening_principal + (loan.opening_principal_paid ?? 0), 0)],
    ["Tracked principal outstanding", loans.reduce((sum, loan) => sum + loan.outstanding, 0)],
    ["Principal repaid", loans.reduce((sum, loan) => sum + loan.principal_paid + (loan.opening_principal_paid ?? 0), 0), "principal"],
    ["Interest paid", loans.reduce((sum, loan) => sum + loan.interest_paid + (loan.opening_interest_paid ?? 0), 0), "interest"],
    ["Loan cash outflow", loans.reduce((sum, loan) => sum + loan.cash_paid + (loan.opening_principal_paid ?? 0) + (loan.opening_interest_paid ?? 0), 0)]
  ] as const;
  const showRegister = tab === "register";

  return (
    <InternalShell user={user} active="loans">
      <header className="topbar">
        <div><a href="/finance" className="eyebrow">Financial Cockpit</a><h1>Institutional Loans</h1></div>
        <div className="toolbar">
        <button className="btn secondary" type="button" disabled={busy || (!ready && !error)} onClick={() => void refreshRegister()}>
          <RefreshCw size={16} /> {refreshing ? "Refreshing..." : "Refresh"}
        </button>
        {showRegister && <button className="btn primary" type="button" disabled={!ready || busy} onClick={() => setEditing(!editing)}>
          {editing ? <X size={16} /> : <Plus size={16} />} {editing ? "Cancel" : "Add Loan"}
        </button>}
        </div>
      </header>
      <div className="view-tabs" role="group" aria-label="Loans views">
        <button className={`tab-button ${showRegister ? "active" : ""}`} type="button" aria-pressed={showRegister}
          onClick={() => setTab("register")}>Loan Register</button>
        <button className={`tab-button ${!showRegister ? "active" : ""}`} type="button" aria-pressed={!showRegister}
          onClick={() => setTab("drafts")}>Document Schedule Drafts</button>
      </div>
      {error && <div className="banner error" role="alert">{error}</div>}
      {!ready && !error && <p>Loading loans...</p>}
      {showRegister && ready && loans.length > 0 && <section className="metrics-grid">
        {totals.map(([label, value, detail]) => detail ? (
          <button key={label} className="metric-card metric-action" type="button" aria-expanded={paidDetail === detail}
            aria-controls="loan-paid-breakdown"
            onClick={() => setPaidDetail(paidDetail === detail ? undefined : detail)}>
            <div className="metric-label">{label}</div><div className="metric-value">{money(value)}</div>
          </button>
        ) : <article key={label} className="metric-card">
          <div className="metric-label">{label}</div><div className="metric-value">{money(value)}</div>
        </article>)}
      </section>}
      {showRegister && paidDetail && <section className="panel" id="loan-paid-breakdown">
        <div className="panel-header">
          <h2>{paidDetail === "principal" ? "Principal Repaid" : "Interest Paid"} by Loan</h2>
          <button className="icon-btn" type="button" aria-label="Close breakdown" onClick={() => setPaidDetail(undefined)}><X size={16} /></button>
        </div>
        <div className="table-wrap"><table>
          <thead><tr><th>Lender</th><th>Through Opening Date</th><th>Later Linked Debits</th><th>Total Paid</th>
            {paidDetail === "interest" && <><th>Prepaid Interest</th><th>Upfront Fees</th></>}
          </tr></thead>
          <tbody>{loans.map((loan) => {
            const principal = paidDetail === "principal";
            const opening = (principal ? loan.opening_principal_paid : loan.opening_interest_paid) ?? 0;
            const linked = principal ? loan.principal_paid : loan.interest_paid;
            return <tr key={loan.id}>
              <td>{loan.lender}<div className="small muted">{loan.opening_date}</div></td>
              <td>{money(opening)}</td><td>{money(linked)}</td><td><strong>{money(opening + linked)}</strong></td>
              {!principal && <><td>{money(loan.prepaid_interest)}</td><td>{money(loan.upfront_fees)}</td></>}
            </tr>;
          })}</tbody>
        </table></div>
        <h3>Bank Debits Through Opening Date</h3>
        <div className="table-wrap"><table>
          <thead><tr><th>Lender</th><th>Date</th><th>Bank Debit</th><th>Cash Outflow</th><th>Principal</th><th>Interest</th></tr></thead>
          <tbody>{loans.flatMap((loan) => (loan.opening_payments ?? []).map((payment) => (
            <tr key={payment.transaction_id}>
              <td>{loan.lender}</td><td>{payment.payment_date}</td><td>{payment.description}</td>
              <td>{money(payment.cash_amount)}</td><td>{money(payment.principal_amount)}</td>
              <td>{money(payment.interest_amount)}{loan.repayment_type === "EMI" && <div className="small muted">Schedule-based split</div>}</td>
            </tr>
          )))}</tbody>
        </table></div>
      </section>}
      {showRegister && editing && <form className="panel" onSubmit={addLoan}>
        <h2>Add Loan</h2>
        <div className="form-grid">
          <label>Lender<input name="lender" maxLength={160} required /></label>
          <label>Repayment type<select name="repayment_type"><option value="EMI">EMI</option><option value="PRINCIPAL_ONLY">Principal-only NACH</option><option value="TERMS_PENDING">Terms pending</option></select></label>
          <label>Annual interest rate (%)<input name="annual_interest_rate" type="number" min="0" max="100" step="0.0001" /></label>
          <label>Opening balance date<input name="opening_date" type="date" required /></label>
          <label>Opening principal (INR)<input name="opening_principal" type="number" min="0.01" step="0.01" required /></label>
          <label>Prepaid interest (INR)<input name="prepaid_interest" type="number" min="0" step="0.01" defaultValue="0" /></label>
          <label>Upfront fees (INR)<input name="upfront_fees" type="number" min="0" step="0.01" defaultValue="0" /></label>
          <label className="full">Google Drive document or folder link<input name="document_url" type="url" maxLength={2048} /></label>
        </div>
        <button className="btn primary" type="submit" disabled={busy}>Save Loan</button>
      </form>}
      {showRegister && ready && <section className="panel">
        <h2>Loan Register</h2>
        <p className="muted">Balances use the recorded opening principal and linked bank debits. They may differ from lender statements.</p>
        {loans.length === 0 ? <p>No loans recorded.</p> : <div className="table-wrap"><table>
          <thead><tr><th>Lender</th><th>Opening principal</th><th>Principal repaid</th><th>Interest paid</th><th>Outstanding</th><th>Documents and payments</th></tr></thead>
          <tbody>{loans.map((loan) => <tr key={loan.id}>
            <td><strong>{loan.lender}</strong><div className="small muted">{loan.repayment_type === "EMI" ? "EMI" : loan.repayment_type === "PRINCIPAL_ONLY" ? "Principal-only NACH" : "Terms pending"} · {loan.opening_date}</div>
              {loan.annual_interest_rate != null && <div className="small muted">{loan.annual_interest_rate}% p.a.</div>}
              {loan.review_note && <details>
                <summary><span className="status-pill warn">Needs review</span></summary>
                <p className="small muted">{loan.review_note}</p>
              </details>}
            </td>
            <td>{money(loan.opening_principal)}</td><td>{money(loan.principal_paid + (loan.opening_principal_paid ?? 0))}</td>
            <td>{money(loan.interest_paid + (loan.opening_interest_paid ?? 0))}
              {loan.prepaid_interest > 0 && <div className="small muted">Prepaid {money(loan.prepaid_interest)}</div>}
              {loan.upfront_fees > 0 && <div className="small muted">Upfront fees {money(loan.upfront_fees)}</div>}
            </td>
            <td><strong>{money(loan.outstanding)}</strong><div className="small muted">{loan.payment_count + (loan.opening_payments?.length ?? 0)} bank debits</div></td>
            <td>
              {loan.document_url && <a className="btn secondary" href={loan.document_url} target="_blank" rel="noreferrer"><ExternalLink size={15} /> Drive</a>}
              {loan.documents.map((doc) => <button className="btn secondary" type="button" key={doc.id} onClick={() => void download(doc.id, doc.filename)}><Download size={15} /> {doc.filename}</button>)}
              <form className="button-row" onSubmit={(event) => attach(event, loan.id)}>
                <input name="file" type="file" accept="application/pdf,.pdf" aria-label={`Select PDF for ${loan.lender}`} required />
                <button className="btn secondary" type="submit" disabled={busy}><Upload size={15} /> Upload PDF</button>
              </form>
              <button className="btn secondary" type="button" disabled={busy} onClick={() => void chooseLoan(loan)}><Link2 size={15} /> Link Debit</button>
              {loan.repayment_type === "EMI" && loan.match_amount != null && <button className="btn secondary" type="button" disabled={busy} onClick={() => {
                setSplitDraft(undefined);
                setSplitLoan(loan);
              }}>Approve Monthly Split</button>}
            </td>
          </tr>)}</tbody>
        </table></div>}
      </section>}
      {!showRegister && ready && <section className="panel">
        <h2>Document Schedule Drafts</h2>
        {drafts.length === 0 ? <p>No document schedule drafts.</p> : <>
        <label>Lender <select value={draftLender} onChange={(event) => setDraftLender(event.target.value)}>
          <option value="">All lenders</option>
          {[...new Set(drafts.map((draft) => draft.lender))].map((lender) => <option key={lender}>{lender}</option>)}
        </select></label>
        <div className="table-wrap"><table>
          <thead><tr><th>Loan / Month</th><th>Principal</th><th>Interest</th><th>Scheduled EMI</th><th>Bank Debits</th><th>Review</th><th>Action</th></tr></thead>
          <tbody>{drafts.filter((draft) => !draftLender || draft.lender === draftLender).map((draft) => {
            const loan = loans.find((item) => item.id === draft.loan_id);
            const splitDiffers = Math.round((draft.principal_amount + draft.interest_amount - draft.installment_amount) * 100) !== 0;
            const bankDiffers = draft.bank_amount !== null && draft.bank_amount !== draft.installment_amount;
            const needsReview = draft.illustrative || splitDiffers || bankDiffers || draft.debit_count > 1;
            const historical = draft.payment_month < draft.opening_date.slice(0, 7) + "-01"
              || (draft.repayment_type !== "PRINCIPAL_ONLY" && draft.payment_month === draft.opening_date.slice(0, 7) + "-01");
            const principalOnly = draft.repayment_type === "PRINCIPAL_ONLY";
            return <tr key={`${draft.loan_id}-${draft.payment_month}`}>
              <td>{draft.lender}<div className="small muted">{draft.payment_month.slice(0, 7)}</div></td>
              <td>{money(draft.principal_amount)}</td><td>{money(draft.interest_amount)}</td><td>{money(draft.installment_amount)}</td>
              <td>{draft.bank_amount === null ? "No debit found" : money(draft.bank_amount)}</td>
              <td><span className={`status-pill ${needsReview ? "warn" : ""}`}>{draft.approved_interest !== null ? "Split approved" : needsReview ? "Needs review" : "Draft"}</span>
                {draft.illustrative && <div className="small muted">Illustrative schedule</div>}
                {splitDiffers && <div className="small muted">Printed split differs from scheduled EMI</div>}
                {bankDiffers && <div className="small muted">Bank difference {money(draft.bank_amount! - draft.installment_amount)}</div>}
                {draft.debit_count > 1 && <div className="small muted">Multiple bank debits</div>}
                {historical && <div className="small muted">Opening balance period</div>}
                {principalOnly && <div className="small muted">Principal-only NACH</div>}
              </td>
              <td>{!historical && loan?.repayment_type === "EMI" && <button className="btn secondary" type="button" disabled={busy} onClick={() => {
                setSplitDraft(draft);
                setSplitLoan(loan);
              }}>Review Split</button>}</td>
            </tr>;
          })}</tbody>
        </table></div>
        </>}
      </section>}
      {showRegister && ready && <section className="panel">
        <h2>Loan Matches to Review</h2>
        {reviews.length === 0 ? <p>No loan matches to review.</p> : <div className="table-wrap"><table>
          <thead><tr><th>Date</th><th>Bank Debit</th><th>Amount</th><th>Review Reason</th><th>Action</th></tr></thead>
          <tbody>{reviews.map((item) => <tr key={item.transaction_id}>
            <td>{item.payment_date}</td><td>{item.description}</td><td>{money(item.amount)}</td><td>{item.reason}</td>
            <td><button className="btn secondary" type="button" disabled={busy} onClick={() => {
              setReview(item);
              setReviewLoan(item.loan_id ?? "");
            }}>Review</button></td>
          </tr>)}</tbody>
        </table></div>}
      </section>}
      {showRegister && review && <form className="panel" onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        void mutate(async () => {
          await linkFinanceLoanPayment(reviewLoan, review.transaction_id, String(form.get("interest") ?? "").trim() || null);
          setReview(undefined);
        });
      }}>
        <h2>Review Debit · {money(review.amount)}</h2>
        <div className="form-grid">
          <label>Loan<select required value={reviewLoan} onChange={(event) => setReviewLoan(event.target.value)}>
            <option value="">Select a loan</option>
            {loans.map((loan) => <option key={loan.id} value={loan.id}>{loan.lender}</option>)}
          </select></label>
          {loans.find((loan) => loan.id === reviewLoan)?.repayment_type === "EMI" &&
            <label>Verified interest (INR)<input name="interest" type="number" min="0" max={review.amount} step="0.01" required /></label>}
        </div>
        <div className="button-row">
          <button className="btn primary" type="submit" disabled={busy}>Confirm Payment</button>
          <button className="btn secondary" type="button" disabled={busy} onClick={() => void mutate(async () => {
            await dismissFinanceLoanReview(review.transaction_id);
            setReview(undefined);
          })}>Dismiss Match</button>
          <button className="btn secondary" type="button" onClick={() => setReview(undefined)}>Cancel</button>
        </div>
      </form>}
      {splitLoan && showRegister === !splitDraft && <form key={`${splitLoan.id}-${splitDraft?.payment_month ?? "manual"}`} className="panel" onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        void mutate(async () => {
          await saveFinanceLoanSplit(splitLoan.id, String(form.get("month")), String(form.get("interest")));
          setSplitLoan(undefined);
        });
      }}>
        <h2>Approve Monthly Split · {splitLoan.lender}</h2>
        <div className="form-grid">
          <label>Payment month<input name="month" type="month" defaultValue={splitDraft?.payment_month.slice(0, 7)} readOnly={Boolean(splitDraft)} required /></label>
          <label>Approved interest (INR)<input name="interest" type="number" min="0" max={splitLoan.match_amount ?? undefined} step="0.01" defaultValue={splitDraft?.approved_interest ?? splitDraft?.interest_amount} required /></label>
        </div>
        {splitDraft && <p className="muted">Document principal {money(splitDraft.principal_amount)} · Scheduled EMI {money(splitDraft.installment_amount)}. Principal on a matched debit is the bank amount less the approved interest.</p>}
        <div className="button-row">
          <button className="btn primary" type="submit" disabled={busy}>Save Split</button>
          <button className="btn secondary" type="button" onClick={() => setSplitLoan(undefined)}>Cancel</button>
        </div>
      </form>}
      {showRegister && loans.some((loan) => loan.payments.length > 0) && <section className="panel">
        <h2>Linked Payments</h2>
        <div className="table-wrap"><table>
          <thead><tr><th>Lender</th><th>Date</th><th>Cash outflow</th><th>Principal</th><th>Interest</th><th>Action</th></tr></thead>
          <tbody>{loans.flatMap((loan) => loan.payments.map((payment) => <tr key={payment.transaction_id}>
            <td>{loan.lender}</td><td>{payment.payment_date}</td><td>{money(payment.cash_amount)}</td>
            <td>{money(payment.principal_amount)}</td><td>{money(payment.interest_amount)}</td>
            <td><button className="btn secondary" type="button" disabled={busy}
              onClick={() => void mutate(async () => { await unlinkFinanceLoanPayment(loan.id, payment.transaction_id); })}>
              <X size={15} /> Unlink
            </button></td>
          </tr>))}</tbody>
        </table></div>
      </section>}
      {showRegister && selected && <form className="panel" onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        void mutate(async () => {
          await linkFinanceLoanPayment(selected.id, transactionId, String(form.get("interest") ?? "").trim() || null);
          setSelected(undefined);
        });
      }}>
        <h2>Link Bank Debit · {selected.lender}</h2>
        <div className="form-grid">
          <label className="full">Bank debit<select required value={transactionId} onChange={(event) => setTransactionId(event.target.value)}>
            <option value="">{busy ? "Loading debits..." : "Select a debit"}</option>
            {candidates.map((item) => <option key={item.id} value={item.id}>{item.transaction_date.slice(0, 10)} · {money(item.amount)} · {item.description}</option>)}
          </select></label>
          {selected.repayment_type !== "PRINCIPAL_ONLY" && candidate && candidate.cashflow_group !== "LOAN_INTEREST" &&
            <label>Verified interest (INR)<input key={candidate.id} name="interest" type="number" min="0" max={candidate.amount} step="0.01" defaultValue={candidate.loan_emi_interest_amount ?? ""} required /></label>}
        </div>
        <div className="button-row">
          <button className="btn secondary" type="button" onClick={() => setSelected(undefined)}>Cancel</button>
          <button className="btn primary" type="submit" disabled={busy || !candidate}>Link Payment</button>
        </div>
      </form>}
    </InternalShell>
  );
}
