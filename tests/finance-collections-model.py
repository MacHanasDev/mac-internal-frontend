"""Opening dues and new-order timing are separate; cash recovery is not new profit."""
from pathlib import Path
import runpy,sys,copy
services=Path(__file__).resolve().parents[2]/'Macproc-backend-final/app/services'
sys.path.insert(0,str(services));sys.path.insert(0,sys.argv[1] if len(sys.argv)>1 else str(services))
from finance_planning import calculate,current_values
fixture=runpy.run_path(str(Path(__file__).with_name('profitability-levers-model.py')))['fixture']
s=fixture();s['cash_balance']={'amount':10000,'balance_date':'2026-12-06'}
s['assumptions'].update(receivables=3000,receivable_recovery_pct=100,client_payment_days=60,opening_collection_days=30,opening_collection_start='2026-12-09',salary_reduction_pct=0,expense_reduction_pct=0)
v=current_values(s).model_dump();original=copy.deepcopy(s)
p=calculate(s,v);rows=p['projection']['rows']
assert rows[0]['opening_receivable_collections']==2900 and rows[1]['opening_receivable_collections']==100
assert sum(r['opening_receivable_collections'] for r in rows)==3000
assert rows[0]['new_sales_collections']==0
assert abs(rows[1]['new_sales_collections']-100*2/31)<.01
late=calculate(s,{**v,'client_payment_days':120})['projection']['rows']
assert [r['opening_receivable_collections'] for r in late]==[r['opening_receivable_collections'] for r in rows]
assert late[1]['new_sales_collections']==0
haircut=calculate(s,{**v,'receivable_recovery_pct':50})['projection']['rows']
assert sum(r['opening_receivable_collections'] for r in haircut)==1500
zero=copy.deepcopy(s);zero['assumptions']['receivables']=0
without=calculate(zero,v)['projection']['rows']
# No OD in this well-funded fixture: collections alter cash, never revenue/gross/net profit.
assert rows[0]['profit']==without[0]['profit'] and rows[0]['revenue']==without[0]['revenue']
assert rows[0]['closing_cash']-without[0]['closing_cash']==2900
assert p['collection_policy']['opening_expected_by']=='2027-01-08'
assert p['assumptions']['bank_balance']==10000 and s==original
# Frozen older snapshots keep the legacy timing until explicitly reset.
legacy=copy.deepcopy(s)
for key in ('opening_collection_days','opening_collection_start'):legacy['assumptions'].pop(key)
old=calculate(legacy,v)['projection']['rows']
assert old[0]['opening_receivable_collections']==1550
print('Collections passed: full opening dues collected once in 30 days from the snapshot date, new sales at 60 days, independent what-if timing, no profit/bank double counting, and legacy snapshot preservation.')
