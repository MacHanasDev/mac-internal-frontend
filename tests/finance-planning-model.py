"""Two-view planner invariants, offline and without AI/database dependencies."""
import sys,runpy,copy
from pathlib import Path
services=Path(__file__).resolve().parents[2]/'Macproc-backend-final/app/services'
sys.path.insert(0,str(services));sys.path.insert(0,sys.argv[1] if len(sys.argv)>1 else str(services))
from finance_planning import current_values,calculate,PlanningValues
from pydantic import ValidationError
fixture=runpy.run_path(str(Path(__file__).with_name('profitability-levers-model.py')))['fixture']
s=fixture();s['assumptions'].update(salary_reduction_pct=0,expense_reduction_pct=0,receivable_recovery_pct=80)
s['cash_balance']={'amount':s['assumptions']['bank_balance'],'balance_date':'2026-12-06'}
original=copy.deepcopy(s);v=current_values(s).model_dump();p=calculate(s,v);b=p['projection']['buckets'];a=p['assumptions']
assert a['survival_reserve_months']==5 and b['reserve']==5*35
assert a['survival_initial_months']==6 and b['initial_survival']==6*35
assert abs(b['initial_vendor']+b['initial_survival']-a['bank_balance'])<.02
assert s==original and p['ai'] is None and p['planning_version']==3
r=p['projection']['rows'][0]
assert r['profit']==r['gross_profit']-r['salary']-r['operating_expenses']-r['interest_expense']
assert r['principal']==3
bridge=a['bank_balance']+r['new_sales_collections']+r['opening_receivable_collections']-r['vendor_payments']-r['salary']-r['operating_expenses']-r['interest_paid']-r['principal']-a['monthly_extra_cash_cost']+r['od_draw']-r['od_repaid']
assert abs(bridge-r['closing_cash'])<.03
# Principal changes cash, not operating or pre-tax profit.
more=copy.deepcopy(s);more['debt_schedule']['periods'][0]['principal']+=10
q=calculate(more,v)['projection']['rows'][0]
assert q['profit']==r['profit'] and q['closing_cash']==r['closing_cash']-10
# A higher payroll increases both expenses and the explicit reserve floor.
q=calculate(s,{**v,'monthly_salaries':30})
assert q['projection']['buckets']['reserve']==5*40
assert q['projection']['buckets']['initial_survival']==6*40
assert q['projection']['rows'][0]['profit']==r['profit']-5
# Faster receipts do not invent P&L or cash.
nood={**v,'od_limit':0};x=calculate(s,nood);y=calculate(s,{**nood,'client_payment_days':0})
assert x['projection']['rows'][0]['profit']==y['projection']['rows'][0]['profit']
# Low bank cash never gets inflated to the reserve.
low=copy.deepcopy(s);low['assumptions']['bank_balance']=100
q=calculate(low,v)['projection']['buckets']
assert q['initial_vendor']+q['initial_survival']==100 and q['first_redline_month']==0
for bad in ({**v,'client_payment_days':1.5},{**v,'margin_pct':float('nan')},{**v,'survival_reserve_months':0}):
 try:PlanningValues.model_validate(bad)
 except ValidationError:pass
 else:raise AssertionError('Invalid or hidden policy edit accepted')
print('Planning passed: six-month opening earmark, five-month warning floor, single bank allocation, principal cash-only, separate payroll, deterministic what-ifs, no imaginary cash and strict inputs.')
