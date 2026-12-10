import type { CustomerOutstanding } from "@/lib/api";
import { planningDate,planningMoney } from "@/lib/finance-planning";
export default function CustomerOutstandingCard({summary,compact=false,loading=false}:{summary?:CustomerOutstanding;compact?:boolean;loading?:boolean}) {
 return <article className={`metric-card customer-outstanding-card ${compact?"compact":""}`} aria-label="Customer outstanding">
  <div className="metric-label">Customer outstanding</div>
  <strong className="metric-value">{summary?planningMoney(summary.total_outstanding):loading?"Loading…":"Not available"}</strong>
  {summary?<><p className="small">Overdue: <strong>{planningMoney(summary.overdue_outstanding)}</strong> <span className="muted">included in the total</span></p><p className="small muted">{summary.open_orders} open orders · Checked {planningDate(summary.as_of)}. Cash still to collect, separate from bank balance.</p></>:<p className="small muted">Refresh finance data to load the current customer ledger total.</p>}
 </article>;
}
