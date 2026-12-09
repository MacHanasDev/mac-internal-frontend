"""Pure calculation checks. Pass a staging service directory, or use the companion backend."""
from pathlib import Path
import copy
import math
import sys

service_dir = Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[2]/'Macproc-backend-final/app/services'
sys.path.insert(0,str(service_dir))
from finance_working_capital import debt_schedule, project_buckets, financing_comparison, upgrade_assumptions, PERSONAL_LOAN_ID
from finance_projection_debt import add_months
from datetime import date,timedelta

def schedule(months=18, principal=0, interest=0):
    start=date(2026,12,7)
    return dict(start_date=start.isoformat(),end_date=(add_months(start,months)-timedelta(days=1)).isoformat(),periods=[dict(month=i+1,period_start=add_months(start,i).isoformat(),period_end=(add_months(start,i+1)-timedelta(days=1)).isoformat(),principal=principal,interest_cash=interest,interest_expense=interest) for i in range(months)])

a=dict(bank_balance=1000,monthly_revenue=100,margin_pct=20,monthly_salaries=10,monthly_expenses=5,salary_reduction_pct=0,expense_reduction_pct=0,
       months=18,revenue_growth_pct=0,client_payment_days=75,receivables=0,receivable_recovery_pct=80,payables=0,payable_months=3,
       survival_reserve_months=5,survival_initial_months=5,od_limit=200,od_annual_rate=15.5,term_annual_rate=16,term_months=36,monthly_extra_cash_cost=0,fundraise_lead_months=6)
s=schedule()
base=project_buckets(a,s,False)
principal=project_buckets(a,schedule(principal=5),False)
interest=project_buckets(a,schedule(interest=1),False)
assert base['rows'][0]['profit']==principal['rows'][0]['profit']
assert base['rows'][0]['operating_profit']==principal['rows'][0]['operating_profit']
assert math.isclose(base['rows'][0]['closing_cash']-principal['rows'][0]['closing_cash'],5)
assert math.isclose(base['rows'][0]['profit']-interest['rows'][0]['profit'],1)
assert base['rows'][0]['new_sales_collections']==0 and base['rows'][1]['new_sales_collections']==0
assert math.isclose(base['rows'][2]['new_sales_collections'],round(100*15/31,2))
assert project_buckets({**a,'client_payment_days':0},s,False)['rows'][0]['profit']==base['rows'][0]['profit']

# Vendor credit never goes to payroll, even with unused OD headroom.
od=project_buckets({**a,'bank_balance':75},s,True)
assert od['rows'][0]['od_draw']==80
assert od['rows'][0]['realised_margin_transfer']==0
assert od['rows'][0]['survival_cash']<60
assert od['buckets']['first_redline_month']==1
assert od['buckets']['survival_funding_gap']>0
for row in od['rows']:
    assert abs(row['vendor_cash']+row['survival_cash']-row['closing_cash'])<.02
    assert -0.01<=row['od_balance']<=a['od_limit']+.01
    assert abs(row['od_available']+row['od_balance']-a['od_limit'])<.02
assert abs(od['buckets']['initial_vendor']+od['buckets']['initial_survival']-75)<.01

# Reducing-balance EMI is cash principal plus accrued interest, never a profit credit.
loan=project_buckets(a,s,False,survival_loan=100)
assert math.isclose(base['rows'][0]['profit']-loan['rows'][0]['profit'],round(100*.16/12,2),abs_tol=.01)
assert loan['term_loan']['ending_balance']<100
assert loan['rows'][1]['term_interest']<loan['rows'][0]['term_interest']

register={'items':[],'schedule_drafts':[]}
founders={'items':[{'id':PERSONAL_LOAN_ID,'lender':'Prashanth','principal_outstanding':500000,'annual_interest_rate':16.8,'interest_outstanding':100}, {'id':'other','lender':'Other','principal_outstanding':120000,'annual_interest_rate':12,'interest_outstanding':200}]}
ds=debt_schedule(register,founders,'2026-12-06',18)
assert all(p['other_personal_interest_paid']==0 for p in ds['periods'][:8])
assert ds['periods'][8]['other_personal_interest_paid']==10800
assert ds['periods'][9]['other_personal_interest_paid']==1200
assert ds['periods'][7]['interest_expense']==ds['periods'][8]['interest_expense']==8200
assert all(p['principal']==0 for p in ds['periods'])
assert ds['personal_interest_monthly']==7000
assert ds['opening_personal_interest_unpaid']==300
personal=project_buckets(a,ds,False)
assert personal['rows'][7]['unpaid_interest']==9900
assert personal['rows'][8]['unpaid_interest']==300

# Splitting legacy combined expenses preserves the total and existing cost-cut targets.
upgraded=upgrade_assumptions({'monthly_expenses':100,'expense_reduction_pct':20}, {'assumptions':a,'expense_split':{'salaries':80,'total':100}})
assert upgraded['monthly_salaries']==80 and upgraded['monthly_expenses']==20
assert upgraded['salary_reduction_pct']==20
assert upgraded['client_payment_days']==75 and upgraded['personal_catchup']==1

cases=financing_comparison({**a,'bank_balance':100,'monthly_revenue':10},s)
assert cases['term_loan_solved']
assert cases['term_loan']['buckets']['additional_funding']<=.01
assert cases['term_loan']['first_profitable_month'] is None
assert cases['term_loan']['term_loan']['months']==36
assert cases['term_loan']['term_loan']['annual_rate']==16
print('Working-capital checks passed: salary split, 75-day calendar cohorts, principal vs profit, OD ring-fencing, bucket reconciliation, five-month redline, reducing EMI, month-9 arrears without double expense, historical liabilities and loan sizing without invented profitability.')
