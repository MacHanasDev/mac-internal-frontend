export type UserProfile = {
  username: string;
  full_name?: string | null;
  phone?: string | null;
  role?: string | null;
  roles?: string[] | null;
  app?: string | null;
  allowed_apps?: string[] | null;
};

export type DashboardSummary = {
  total_employees: number;
  active_employees: number;
  pending_leave_requests: number;
  open_action_items: number;
  overdue_action_items: number;
  open_payroll_runs: number;
};

export type Employee = {
  id: string;
  employee_code: string;
  full_name: string;
  app_user_id?: string | null;
  app_user_email?: string | null;
  work_email?: string | null;
  personal_email?: string | null;
  phone?: string | null;
  department?: string | null;
  designation?: string | null;
  employment_type: string;
  employment_status: string;
  joining_date?: string | null;
  exit_date?: string | null;
  manager_employee_id?: string | null;
  manager_name?: string | null;
};

export type EmployeeBankAccount = {
  id: string;
  bank_name?: string | null;
  account_number?: string | null;
  ifsc_code?: string | null;
  account_type?: string | null;
  status?: string | null;
  updated_at?: string | null;
};

export type LeaveMonthlySummary = {
  id: string;
  period_start: string;
  period_end: string;
  leave_type: string;
  total_days?: number | string | null;
  count_status: string;
  raw_leave_note?: string | null;
};

export type LeaveBalance = {
  id: string;
  leave_type: string;
  effective_year: number;
  balance_period_start: string;
  base_balance_days: number | string;
  monthly_accrual_days: number | string;
  months_accrued_since_period_start: number | string;
  current_balance_days: number | string;
  used_days: number | string;
  pending_days: number | string;
};

export type EmployeeDetail = Employee & {
  bank_account?: EmployeeBankAccount | null;
  leave_monthly_summaries?: LeaveMonthlySummary[];
  leave_balances?: LeaveBalance[];
};

export type LeaveRequest = {
  id: string;
  employee_id: string;
  employee_name?: string | null;
  employee_code?: string | null;
  leave_type: string;
  start_date: string;
  end_date: string;
  total_days: number;
  reason?: string | null;
  status: string;
  rejection_reason?: string | null;
};

export type SalaryStructure = {
  id: string;
  employee_id: string;
  employee_name?: string | null;
  employee_code?: string | null;
  effective_from: string;
  effective_to?: string | null;
  currency: string;
  ctc_annual: number;
  basic_monthly: number;
  hra_monthly: number;
  special_allowance_monthly: number;
  other_allowances_monthly: number;
  employer_pf_monthly: number;
  variable_pay_annual: number;
  status: string;
};

export type PayrollRun = {
  id: string;
  period_start: string;
  period_end: string;
  pay_date?: string | null;
  status: string;
  notes?: string | null;
  line_count: number;
  total_gross_pay: number;
  total_net_pay: number;
};

export type PayrollLine = {
  id: string;
  payroll_run_id: string;
  employee_id: string;
  employee_name?: string | null;
  employee_code?: string | null;
  paid_days: number;
  leave_without_pay_days: number;
  gross_pay: number;
  deductions: number;
  tax_deduction: number;
  reimbursements: number;
  net_pay: number;
};

export type ActionItem = {
  id: string;
  employee_id?: string | null;
  employee_name?: string | null;
  title: string;
  description?: string | null;
  category: string;
  priority: string;
  status: string;
  due_date?: string | null;
};

export type AuditEvent = {
  id: string;
  table_name: string;
  record_id?: string | null;
  event_type: string;
  actor_email?: string | null;
  actor_role?: string | null;
  occurred_at: string;
  changed_fields?: string[] | null;
  reason?: string | null;
};

export type FinanceSummary = {
  total_inflow: number;
  total_outflow: number;
  net_cash_movement: number;
  customer_receipts: number;
  supplier_payments: number;
  salary_cost: number;
  operating_expenses: number;
  tax_payments: number;
  bank_charges: number;
  interest_income: number;
  investor_investments: number;
  loan_disbursements: number;
  loan_repayments: number;
  loan_emi?: number;
  loan_interest: number;
  unclassified_inflow: number;
  unclassified_outflow: number;
  transaction_count: number;
  needs_review_count: number;
};

export type FinanceMonthly = {
  pnl_loan_interest?: number;
  ebt_expenses?: number;
  month: string;
  total_inflow: number;
  total_outflow: number;
  net_cash_movement: number;
  customer_receipts: number;
  supplier_payments: number;
  salary_cost: number;
  operating_expenses: number;
  investor_investments: number;
  internal_transfer_inflow?: number;
  internal_transfer_outflow?: number;
  loan_disbursements: number;
  loan_repayments: number;
  loan_emi?: number;
  loan_interest: number;
  unclassified_total: number;
};

export type FinanceGroupTotal = {
  cashflow_group: string;
  direction: string;
  transaction_count: number;
  amount: number;
};

export type FinanceCounterpartyTotal = {
  counterparty_type: string;
  counterparty_name: string;
  cashflow_group: string;
  transaction_count: number;
  amount: number;
};

export type FinanceProfitabilityPeriod = {
  sort_order: number;
  period_key: string;
  period_label: string;
  period_start: string;
  period_end: string;
  customer_payments: number;
  goods_purchased: number;
  operating_margin_amount: number;
  operating_margin_pct?: number | null;
  ebt_expenses: number;
  earnings_before_tax_amount: number;
  earnings_before_tax_pct?: number | null;
};

export type FinanceProfitability = {
  fy_label: string;
  period_start: string;
  period_end: string;
  quarters: FinanceProfitabilityPeriod[];
  overall?: FinanceProfitabilityPeriod | null;
};

export type FinanceCategories = {
  cashflow_groups: string[];
  counterparty_types: string[];
  pl_categories: string[];
};

export type CustomerOutstanding = { total_outstanding: number; overdue_outstanding: number; open_orders: number; as_of: string; source: string };

export type FinanceDashboard = {
  customer_outstanding?: CustomerOutstanding;
  summary: FinanceSummary;
  monthly: FinanceMonthly[];
  profitability?: FinanceProfitability | null;
  groups: FinanceGroupTotal[];
  top_counterparties: FinanceCounterpartyTotal[];
};

export type FinanceTransaction = {
  id: string;
  transaction_date: string;
  value_date?: string | null;
  description: string;
  reference_no?: string | null;
  amount: number;
  direction: "DR" | "CR";
  signed_amount: number;
  loan_emi_interest_amount?: number | string | null;
  balance?: number | null;
  cashflow_group: string;
  pl_category: string;
  pl_subcategory?: string | null;
  counterparty_type: string;
  counterparty_name?: string | null;
  is_internal_transfer: boolean;
  is_reviewed: boolean;
  classification_confidence: number;
  classification_source: string;
  notes?: string | null;
  bank_name?: string | null;
  account_number_masked?: string | null;
};

export type FinanceImport = {
  id: string;
  file_name: string;
  source_format: string;
  statement_period_start?: string | null;
  statement_period_end?: string | null;
  rows_seen: number;
  rows_imported: number;
  rows_duplicate: number;
  rows_error: number;
  status: string;
  created_at: string;
  bank_name?: string | null;
  account_number_masked?: string | null;
};

export type FinanceUploadResult = {
  import: FinanceImport;
  bank_account: {
    id: string;
    entity_name: string;
    bank_name?: string | null;
    account_number_masked: string;
  };
  summary: {
    rows_seen: number;
    rows_imported: number;
    rows_duplicate: number;
    rows_error: number;
  };
};

export type FinanceClassificationRule = {
  id: string;
  rule_name: string;
  match_type: string;
  pattern: string;
  cashflow_group: string;
  pl_category: string;
  pl_subcategory?: string | null;
  counterparty_type: string;
  counterparty_name?: string | null;
  is_internal_transfer: boolean;
  priority: number;
  is_active: boolean;
  auto_created: boolean;
  support_count: number;
  match_count: number;
  correction_count: number;
  precision_score: number;
  last_matched_at?: string | null;
  last_confirmed_at?: string | null;
  created_at: string;
  updated_at: string;
};

export type ListResponse<T> = {
  items: T[];
  total: number;
};

const API_BASE = process.env.NEXT_PUBLIC_INTERNAL_API_BASE || "/api/backend";
const TOKEN_KEY = "mac.internal.token";
const APP_CONTEXT = "mac_internal";

export function getToken() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string) {
  window.localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  window.localStorage.removeItem(TOKEN_KEY);
}

function requestHeaders(options: RequestInit = {}) {
  const headers = new Headers(options.headers || {});
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
  if (!isFormData) headers.set("content-type", "application/json");
  headers.set("x-app-context", APP_CONTEXT);
  return headers;
}

async function refreshAccessToken() {
  const response = await fetch(`${API_BASE}/auth/refresh`, {
    method: "POST",
    headers: requestHeaders(),
    credentials: "include"
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.access_token) {
    clearToken();
    throw new Error("Session expired. Please sign in again.");
  }
  setToken(String(payload.access_token));
  return payload as { access_token: string; token_type: string };
}

async function request<T>(path: string, options: RequestInit = {}, retryAuth = true): Promise<T> {
  const token = getToken();
  const headers = requestHeaders(options);
  if (token) headers.set("authorization", `Bearer ${token}`);

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: "include"
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && retryAuth && path !== "/auth/login" && path !== "/auth/refresh") {
      await refreshAccessToken();
      return request<T>(path, options, false);
    }
    const detail = payload?.detail ?? payload?.message;
    const validationMessage = Array.isArray(detail) ? detail.map((issue) => {
      if (!issue || typeof issue.msg !== "string") return "";
      const field = Array.isArray(issue.loc) ? issue.loc.filter((part: unknown) => part !== "body").join(".") : "";
      return field ? `${field}: ${issue.msg}` : issue.msg;
    }).filter(Boolean).join("; ") : "";
    throw new Error((typeof detail === "string" && detail) || validationMessage || `Request failed ${response.status}`);
  }
  return payload as T;
}

export async function login(username: string, password: string) {
  const payload = await request<{ access_token: string; token_type: string }>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password, app: APP_CONTEXT })
  });
  setToken(payload.access_token);
  return payload;
}

export async function getProfile() {
  return request<UserProfile>("/auth/me");
}

export type InternalUser = { email: string; full_name: string | null; role: string; status: string; access: string[] };

export function listInternalUsers() {
  return request<{ items: InternalUser[] }>("/auth/internal/users", { cache: "no-store" });
}

export async function getHrDashboard() {
  return request<{ summary: DashboardSummary; latest_payroll_run?: PayrollRun | null }>("/pgvector/hr/dashboard");
}

export async function listEmployees(params = "") {
  return request<ListResponse<Employee>>(`/pgvector/hr/employees${params}`);
}

export async function getEmployeeDetail(id: string) {
  return request<{ item: EmployeeDetail }>(`/pgvector/hr/employees/${id}/details`);
}

export async function saveEmployee(payload: Partial<Employee>, id?: string) {
  return request<{ item: Employee }>(id ? `/pgvector/hr/employees/${id}` : "/pgvector/hr/employees", {
    method: id ? "PATCH" : "POST",
    body: JSON.stringify(payload)
  });
}

export async function listLeaveRequests(params = "") {
  return request<ListResponse<LeaveRequest>>(`/pgvector/hr/leave-requests${params}`);
}

export async function saveLeaveRequest(payload: Partial<LeaveRequest>, id?: string) {
  return request<{ item: LeaveRequest }>(id ? `/pgvector/hr/leave-requests/${id}` : "/pgvector/hr/leave-requests", {
    method: id ? "PATCH" : "POST",
    body: JSON.stringify(payload)
  });
}

export async function listSalaryStructures() {
  return request<ListResponse<SalaryStructure>>("/pgvector/hr/salary-structures");
}

export async function saveSalaryStructure(payload: Partial<SalaryStructure> & { audit_reason?: string }, id?: string) {
  return request<{ item: SalaryStructure }>(id ? `/pgvector/hr/salary-structures/${id}` : "/pgvector/hr/salary-structures", {
    method: id ? "PATCH" : "POST",
    body: JSON.stringify(payload)
  });
}

export async function listPayrollRuns() {
  return request<ListResponse<PayrollRun>>("/pgvector/hr/payroll-runs");
}

export async function savePayrollRun(payload: Partial<PayrollRun> & { audit_reason?: string }, id?: string) {
  return request<{ item: PayrollRun }>(id ? `/pgvector/hr/payroll-runs/${id}` : "/pgvector/hr/payroll-runs", {
    method: id ? "PATCH" : "POST",
    body: JSON.stringify(payload)
  });
}

export async function listPayrollLines(payrollRunId: string) {
  return request<ListResponse<PayrollLine>>(`/pgvector/hr/payroll-runs/${payrollRunId}/lines`);
}

export async function savePayrollLine(
  payrollRunId: string,
  payload: Partial<PayrollLine> & { audit_reason?: string },
  id?: string
) {
  return request<{ item: PayrollLine }>(id ? `/pgvector/hr/payroll-run-lines/${id}` : `/pgvector/hr/payroll-runs/${payrollRunId}/lines`, {
    method: id ? "PATCH" : "POST",
    body: JSON.stringify(payload)
  });
}

export async function listActionItems(params = "") {
  return request<ListResponse<ActionItem>>(`/pgvector/hr/action-items${params}`);
}

export async function saveActionItem(payload: Partial<ActionItem>, id?: string) {
  return request<{ item: ActionItem }>(id ? `/pgvector/hr/action-items/${id}` : "/pgvector/hr/action-items", {
    method: id ? "PATCH" : "POST",
    body: JSON.stringify(payload)
  });
}

export async function listAuditEvents(params = "") {
  return request<ListResponse<AuditEvent>>(`/pgvector/hr/audit-events${params}`);
}

export async function getFinanceDashboard(params = "") {
  return request<FinanceDashboard>(`/pgvector/finance/dashboard${params}`);
}

export type FinanceLoan = {
  id: string;
  lender: string;
  document_url: string | null;
  repayment_type: "EMI" | "PRINCIPAL_ONLY" | "TERMS_PENDING";
  annual_interest_rate?: number | null;
  opening_date: string;
  opening_principal: number;
  prepaid_interest: number;
  upfront_fees: number;
  review_note: string | null;
  match_amount: number | null;
  outstanding: number;
  principal_paid: number;
  interest_paid: number;
  opening_principal_paid?: number;
  opening_interest_paid?: number;
  opening_payments?: { transaction_id: string; payment_date: string; cash_amount: number; principal_amount: number; interest_amount: number; description: string }[];
  cash_paid: number;
  payment_count: number;
  documents: { id: string; filename: string }[];
  payments: { transaction_id: string; payment_date: string; cash_amount: number; principal_amount: number; interest_amount: number }[];
};

const loansPath = "/pgvector/finance/loans";

export type FounderLoanCredit = {
  bank_transaction_id: string;
  received_on: string;
  amount: number;
  description: string;
};

export type FounderLoan = FounderLoanCredit & {
  id: string;
  lender: string;
  annual_interest_rate: number | null;
  notes: string | null;
  principal_repaid: number;
  principal_outstanding: number;
  interest_accrued: number | null;
  interest_paid: number;
  interest_outstanding: number | null;
  total_outstanding: number | null;
  repayments: { transaction_id: string; paid_on: string; description: string; principal_amount: number; interest_amount: number }[];
};

export type FounderLoanRepaymentCandidate = {
  transaction_id: string;
  paid_on: string;
  amount: number;
  description: string;
  cashflow_group: string;
  loan_emi_interest_amount: number | null;
};

const founderLoansPath = "/pgvector/finance/founder-loans";

export function listFounderLoans() {
  return request<{ items: FounderLoan[]; available_credits: FounderLoanCredit[]; as_of: string }>(
    `${founderLoansPath}?cache_bust=1`, { cache: "no-store" },
  );
}

export function listFounderLoanRepaymentCandidates(id: string) {
  return request<{ items: FounderLoanRepaymentCandidate[] }>(
    `${founderLoansPath}/${id}/repayment-candidates?cache_bust=1`, { cache: "no-store" },
  );
}

export type FounderRepaymentAllocation = { loan_id: string; principal_amount: string; interest_amount: string };

export function linkFounderLoanRepayment(id: string, transactionId: string, allocations: FounderRepaymentAllocation[]) {
  return request<{ linked: boolean }>(`${founderLoansPath}/${id}/repayments`, {
    method: "POST", body: JSON.stringify({ transaction_id: transactionId, allocations })
  });
}

export function unlinkFounderLoanRepayment(id: string, transactionId: string) {
  return request<unknown>(`${founderLoansPath}/${id}/repayments/${transactionId}`, { method: "DELETE" });
}

export function updateFounderLoanRate(id: string, annualInterestRate: string) {
  return request<{ annual_interest_rate: number }>(`${founderLoansPath}/${id}/rate`, {
    method: "PATCH",
    body: JSON.stringify({ annual_interest_rate: annualInterestRate })
  });
}

export function createFounderLoan(values: { lender: string; bank_transaction_id: string; annual_interest_rate: string; notes: string }) {
  return request<{ id: string }>(founderLoansPath, { method: "POST", body: JSON.stringify(values) });
}

export type FinanceLoanReview = {
  transaction_id: string;
  loan_id: string | null;
  reason: string;
  payment_date: string;
  description: string;
  amount: number;
};

export type FinanceLoanDraft = {
  loan_id: string;
  lender: string;
  repayment_type?: FinanceLoan["repayment_type"];
  opening_date: string;
  payment_month: string;
  principal_amount: number;
  interest_amount: number;
  installment_amount: number;
  illustrative: boolean;
  debit_count: number;
  bank_amount: number | null;
  approved_interest: number | null;
};

export function listFinanceLoans() {
  return request<{ items: FinanceLoan[]; reviews: FinanceLoanReview[]; schedule_drafts: FinanceLoanDraft[] }>(loansPath);
}

export function saveFinanceLoanSplit(loanId: string, month: string, interest: string) {
  return request(`${loansPath}/${loanId}/installment-split`, {
    method: "PUT", body: JSON.stringify({ payment_month: `${month}-01`, interest_amount: interest })
  });
}

export function dismissFinanceLoanReview(transactionId: string) {
  return request(`${loansPath}/review/${transactionId}`, { method: "DELETE" });
}

export function createFinanceLoan(values: Record<string, FormDataEntryValue | null>) {
  return request<{ id: string }>(loansPath, { method: "POST", body: JSON.stringify(values) });
}

export function uploadFinanceLoanDocument(loanId: string, form: FormData) {
  return request<{ id: string }>(`${loansPath}/${loanId}/documents`, { method: "POST", body: form });
}

export function linkFinanceLoanPayment(loanId: string, transactionId: string, interestAmount: string | null) {
  return request<{ linked: boolean }>(`${loansPath}/${loanId}/payments`, {
    method: "POST",
    body: JSON.stringify({ transaction_id: transactionId, interest_amount: interestAmount })
  });
}

export function unlinkFinanceLoanPayment(loanId: string, transactionId: string) {
  return request<unknown>(`${loansPath}/${loanId}/payments/${transactionId}`, { method: "DELETE" });
}

export async function downloadFinanceLoanDocument(id: string, retryAuth = true): Promise<Blob> {
  const headers = requestHeaders();
  const token = getToken();
  if (token) headers.set("authorization", `Bearer ${token}`);
  const response = await fetch(`${API_BASE}${loansPath}/documents/${id}`, { headers, credentials: "include" });
  if (response.status === 401 && retryAuth) {
    await refreshAccessToken();
    return downloadFinanceLoanDocument(id, false);
  }
  if (!response.ok) throw new Error("Could not download loan document.");
  return response.blob();
}

export async function listFinanceTransactions(params = "") {
  return request<ListResponse<FinanceTransaction>>(`/pgvector/finance/transactions${params}`);
}

export async function listFinanceImports() {
  return request<ListResponse<FinanceImport>>("/pgvector/finance/imports");
}

export async function listFinanceRules(params = "") {
  return request<ListResponse<FinanceClassificationRule>>(`/pgvector/finance/rules${params}`);
}

export async function updateFinanceRule(ruleId: string, payload: Partial<FinanceClassificationRule>) {
  return request<{ item: FinanceClassificationRule }>(`/pgvector/finance/rules/${ruleId}`, {
    method: "PATCH",
    body: JSON.stringify(payload)
  });
}

export async function getFinanceCategories() {
  return request<FinanceCategories>("/pgvector/finance/categories");
}

export async function uploadBankStatement(form: FormData) {
  return request<FinanceUploadResult>("/pgvector/finance/bank-statements/upload", {
    method: "POST",
    body: form
  });
}

export async function updateFinanceTransactionClassification(
  transactionId: string,
  payload: Partial<FinanceTransaction> & { save_rule?: boolean }
) {
  return request<{ item: FinanceTransaction }>(`/pgvector/finance/transactions/${transactionId}/classification`, {
    method: "PATCH",
    body: JSON.stringify(payload)
  });
}

export async function bulkUpdateFinanceTransactionClassification(
  payload: Partial<FinanceTransaction> & {
    transaction_ids: string[];
    save_rule?: boolean;
    default_unclassified_category?: boolean;
    default_transfer_counterparty?: boolean;
  }
) {
  return request<{ items: FinanceTransaction[]; total: number }>("/pgvector/finance/transactions/classification/bulk", {
    method: "PATCH",
    body: JSON.stringify(payload)
  });
}

// Financial planning uses the same authenticated backend and finance role checks.
export function getProjectionBaseline() {
  return request<import("./finance-projections").ProjectionBaseline>("/pgvector/finance/projection-baseline", { cache: "no-store" });
}

export function analyzeProjection(prompt: string, assumptions: import("./finance-projections").ProjectionAssumptions, bankBalanceDate?: string) {
  return request<import("./finance-projections").ProjectionAnalysis>("/pgvector/finance/projection-analyze", {
    method: "POST", body: JSON.stringify({ prompt, assumptions, bank_balance_date: bankBalanceDate || null })
  });
}

export function listProjectionScenarios(includeScenarioId?: string | null) {
  const query = new URLSearchParams({ latest_outlooks: "true" });
  if (includeScenarioId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(includeScenarioId)) query.set("include_scenario_id", includeScenarioId);
  return request<ListResponse<import("./finance-projections").SavedProjectionScenario>>(`/pgvector/finance/scenarios?${query}`, { cache: "no-store" });
}

export function saveProjectionScenario(name: string, prompt: string, analysis: import("./finance-projections").ProjectionAnalysis, scenarioKey: string) {
  return request<{ item: import("./finance-projections").SavedProjectionScenario }>("/pgvector/finance/scenarios", {
    method: "POST", body: JSON.stringify({
      scenario_name: name, forecast_months: analysis.assumptions.months,
      base_period_start: analysis.baseline.period_start, base_period_end: analysis.baseline.period_end,
      assumptions: { kind: "ai_projection_v1", scenario_key: scenarioKey, prompt, parameters: analysis.assumptions, analysis }
    })
  });
}

export function renameProjectionScenario(id: string, scenarioName: string) {
  return request<ListResponse<import("./finance-projections").SavedProjectionScenario>>(`/pgvector/finance/scenarios/${encodeURIComponent(id)}`, {
    method: "PATCH", body: JSON.stringify({ scenario_name: scenarioName })
  });
}

export function deleteProjectionScenario(id: string) {
  return request<{ deleted: boolean }>(`/pgvector/finance/scenarios/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function restoreProjectionScenario(id: string) {
  return request<ListResponse<import("./finance-projections").SavedProjectionScenario>>(`/pgvector/finance/scenarios/${encodeURIComponent(id)}/restore`, { method: "POST" });
}

export function getProfitabilityLevers(id: string, signal?: AbortSignal) {
  return request<{ plan: import("./profitability-levers").ProfitabilityLeverPlan | null }>(`/pgvector/finance/scenarios/${encodeURIComponent(id)}/profitability-levers`, { cache: "no-store", signal });
}
export function suggestProfitabilityLevers(id: string, signal?: AbortSignal) {
  return request<{ plan: import("./profitability-levers").ProfitabilityLeverPlan }>(`/pgvector/finance/scenarios/${encodeURIComponent(id)}/profitability-levers/suggest`, { method: "POST", signal });
}
export function calculateProfitabilityLevers(id: string, values: import("./profitability-levers").ProfitabilityValues, sourceFingerprint: string, signal?: AbortSignal) {
  return request<import("./profitability-levers").LeverEvaluation>(`/pgvector/finance/scenarios/${encodeURIComponent(id)}/profitability-levers/calculate`, {
    method: "POST", body: JSON.stringify({ values, source_fingerprint: sourceFingerprint }), signal
  });
}
export function saveProfitabilityLevers(id: string, values: import("./profitability-levers").ProfitabilityValues, sourceFingerprint: string, signal?: AbortSignal) {
  return request<{ plan: import("./profitability-levers").ProfitabilityLeverPlan }>(`/pgvector/finance/scenarios/${encodeURIComponent(id)}/profitability-levers`, {
    method: "PUT", body: JSON.stringify({ values, source_fingerprint: sourceFingerprint }), signal
  });
}

export function saveProjectionCashBalance(entry: { source: "manual" | "imported"; amount?: number; balance_date?: string }) {
  return request<{ saved: boolean }>("/pgvector/finance/projection-cash-balance", {
    method: "PUT", body: JSON.stringify(entry)
  });
}

export function getFinanceMis() {
  return request<import("./finance-mis").MisReport>("/pgvector/finance/mis-pnl", { cache: "no-store" });
}

export function getAccountingMargins(groupBy: "month" | "quarter" | "year") {
  return request<{ items: import("./finance-mis").AccountingMarginPeriod[] }>(`/pgvector/finance/accounting-margin?group_by=${groupBy}`, { cache: "no-store" });
}

export function getCurrentPlanning() {
  return request<import("./finance-planning").PlanningSnapshot>("/pgvector/finance/planning/current", { method: "POST" });
}
export function calculatePlanning(sourceId: string, values: import("./finance-planning").PlanningValues, signal?: AbortSignal) {
  return request<import("./finance-projections").ProjectionAnalysis>("/pgvector/finance/planning/calculate", { method: "POST", body: JSON.stringify({ source_id: sourceId, values }), signal });
}
export function reviewPlanning(sourceId: string, values: import("./finance-planning").PlanningValues, signal?: AbortSignal) {
  return request<import("./finance-planning").PlanningReview>("/pgvector/finance/planning/review", { method: "POST", body: JSON.stringify({ source_id: sourceId, values }), signal });
}
export function savePlanning(sourceId: string, values: import("./finance-planning").PlanningValues, name: string, scenarioKey: string, review?: import("./finance-planning").PlanningReview | null) {
  return request<{ item: import("./finance-projections").SavedProjectionScenario }>("/pgvector/finance/planning/save", { method: "POST", body: JSON.stringify({ source_id: sourceId, values, name, scenario_key: scenarioKey, review }) });
}
export function loadPlanning(id: string) {
  return request<import("./finance-planning").PlanningSaved>(`/pgvector/finance/planning/saved/${encodeURIComponent(id)}`, { cache: "no-store" });
}
