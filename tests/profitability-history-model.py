"""Accounting calibration regression checks against an offline six-month fixture."""
import copy,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'Macproc-backend-final/app/services'))
if len(sys.argv)>1:sys.path.insert(0,sys.argv[1])
from finance_profitability_levers import historical_calibration,validate_ai_targets
import runpy
root=runpy.run_path(str(Path(__file__).with_name('profitability-levers-model.py')))['fixture']()
root['assumptions'].update(monthly_revenue=200,margin_pct=20,monthly_salaries=25,monthly_expenses=10,salary_reduction_pct=0,expense_reduction_pct=0,bank_balance=500)
rows=[dict(month=f'2026-{i+6:02d}',revenue=r,costed_revenue=r,margin_amount=r*m/100) for i,(r,m) in enumerate([(400,4),(200,7),(300,3),(100,7),(100,7),(200,5)])]
root['baseline']['historical_trends']={'monthly':rows+[dict(month='2026-12',revenue=1,costed_revenue=1,margin_amount=1)]}
c=historical_calibration(root);v=c['values'];e=c['evidence']
assert v['margin_pct']==6 and v['revenue_growth_pct']==0
assert v['monthly_revenue']==133.33 and v['monthly_salaries']==25 and v['monthly_expenses']==10
assert e['six_month_margin_pct']==100*sum(m['margin_amount'] for m in rows)/sum(m['costed_revenue'] for m in rows)
assert e['revenue_change_pct']<0 and e['observed_compound_growth_pct']<0
assert len(e['months'])==6 and e['end']=='2026-11'
assert v['survival_initial_months']*35<=500
for case in e['cases']:
 s=case['summary'];assert abs(s['extra_funding']-s['vendor_funding']-s['survival_funding'])<.02
validate_ai_targets(root,v)
for change in ({'margin_pct':20},{'revenue_growth_pct':5},{'monthly_salaries':20},{'monthly_revenue':200}):
 try:validate_ai_targets(root,{**v,**change})
 except ValueError:pass
 else:raise AssertionError('Unconfirmed optimistic AI default accepted')
bad=copy.deepcopy(root);bad['baseline']['historical_trends']['monthly']=rows[:2]
try:historical_calibration(bad)
except ValueError:pass
else:raise AssertionError('Missing accounting history fabricated')
print('Historical policy passed: weighted margins, completed periods, negative trend, no invented improvements, cash allocation and bucket reconciliation.')
