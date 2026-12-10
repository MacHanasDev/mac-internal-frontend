"""Financial invariants for saved-source lever previews; no external services."""
from pathlib import Path
import copy
import sys
from datetime import date,timedelta
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'Macproc-backend-final/app/services'))
if len(sys.argv)>1:
    sys.path.insert(0,sys.argv[1])
from pydantic import ValidationError
from finance_projection_debt import add_months
from finance_profitability_levers import ProfitabilityLevers,baseline_levers,apply_levers,evaluate_levers,source_fingerprint,validate_ai_targets
from finance_working_capital import project_buckets

def fixture():
    start=date(2026,12,7)
    a=dict(model_version=2,bank_balance=10000,monthly_revenue=100,margin_pct=50,monthly_salaries=25,monthly_expenses=10,salary_reduction_pct=20,expense_reduction_pct=50,
        months=18,revenue_growth_pct=0,client_payment_days=75,receivables=0,receivable_recovery_pct=80,payables=0,payable_months=3,
        survival_reserve_months=5,survival_initial_months=5,od_limit=0,od_annual_rate=15.5,term_annual_rate=16,term_months=36,monthly_extra_cash_cost=0,fundraise_lead_months=6,
        personal_defer_months=8,personal_catchup=1)
    schedule=dict(start_date=start.isoformat(),end_date=(add_months(start,18)-timedelta(days=1)).isoformat(),
        personal_interest_monthly=0,other_personal_interest_monthly=0,
        periods=[dict(month=i+1,period_start=add_months(start,i).isoformat(),period_end=(add_months(start,i+1)-timedelta(days=1)).isoformat(),principal=3,interest_cash=2,interest_expense=2) for i in range(18)])
    return dict(model_version=2,assumptions=a,debt_schedule=schedule,baseline={'as_of':'2026-12-08'},alternatives=[],ai=None,ai_status='unavailable')

root=fixture();original=copy.deepcopy(root)
values=baseline_levers(root).model_dump()
assert values['monthly_salaries']==20 and values['monthly_expenses']==5
canonical=apply_levers(root,values)
assert canonical['salary_reduction_pct']==canonical['expense_reduction_pct']==0
assert project_buckets(root['assumptions'],root['debt_schedule'])['rows']==project_buckets(canonical,root['debt_schedule'])['rows']
result=evaluate_levers(root,{**values,'margin_pct':60,'monthly_salaries':18})
assert result['summary']['first_month_profit']-result['baseline_summary']['first_month_profit']==12
impacts={impact['key']:impact for impact in result['impacts']}
assert impacts['margin_pct']['first_month_profit_change']==10
assert impacts['monthly_salaries']['first_month_profit_change']==2
assert impacts['monthly_expenses']['first_month_profit_change']==0
assert len(impacts)==8
assert root==original
assert result['preview']['debt_schedule']==root['debt_schedule']
assert result['preview']['assumptions']['bank_balance']==root['assumptions']['bank_balance']
assert result['preview']['assumptions']['personal_defer_months']==8
assert result['preview']['assumptions']['survival_reserve_months']==5

cash=evaluate_levers(root,{**values,'client_payment_days':0})
impact=next(i for i in cash['impacts'] if i['key']=='client_payment_days')
assert impact['first_month_profit_change']==impact['final_month_profit_change']==0
assert impact['funding_change']<0
assert result['source_fingerprint']==source_fingerprint(root)
changed=copy.deepcopy(root);changed['ai']={'text':'new explanation'}
assert source_fingerprint(changed)==source_fingerprint(root)
changed['assumptions']['bank_balance']+=1
assert source_fingerprint(changed)!=source_fingerprint(root)

for changed_values in ({**values,'monthly_salaries':-1},{**values,'margin_pct':float('nan')},{**values,'client_payment_days':75.5},{**values,'bank_balance':100000}):
    try:
        ProfitabilityLevers.model_validate(changed_values)
    except ValidationError:
        pass
    else:
        raise AssertionError('Invalid or non-lever input accepted')
try:
    validate_ai_targets(root,{**values,'client_payment_days':60})
except ValueError:
    pass
else:
    raise AssertionError('AI changed a user-confirmed credit term')
print('Lever checks passed: effective costs counted once, per-lever isolation, combined impact, cash-only collection effects, frozen bank/debt/reserve policy, source fingerprints and strict validation.')
