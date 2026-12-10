"""Finance-only planning roundtrip; every generated record is rolled back."""
import asyncio,copy,inspect,os,sys,json
from types import SimpleNamespace
from unittest.mock import patch
from pathlib import Path
from uuid import UUID,uuid4
backend=Path(__file__).resolve().parents[2]/'Macproc-backend-final'
os.chdir(backend);sys.path.insert(0,str(backend))
from sqlalchemy import text
from fastapi import HTTPException
from app.core.pg_database import get_pg_session_factory,close_pg_engine
from app.api.v1.pgvector.finance import _require_finance_access
from app.api.v1.pgvector.finance_planning import current,preview,save,load,review,CalculationRequest,SaveRequest
class NoCommit:
 def __init__(self,s):self.s=s
 async def execute(self,*a,**k):return await self.s.execute(*a,**k)
 async def commit(self):pass
async def main():
 claims=_require_finance_access(claims={'sub':'prashanthbr@machanas.com'})
 for f in (current,preview,save,load,review):assert inspect.signature(f).parameters['claims'].default.dependency is _require_finance_access
 async with get_pg_session_factory()() as session:
  tx=NoCommit(session)
  try:
   start=await current(session=tx,claims=claims);sid=UUID(start['source_id']);original=copy.deepcopy(start)
   assert start['current']['projection']['buckets']['reserve']==round(5*(start['values']['monthly_salaries']+start['values']['monthly_expenses']),2)
   assert start['current']['projection']['buckets']['initial_survival']==round(6*(start['values']['monthly_salaries']+start['values']['monthly_expenses']),2)
   assert start['values']['client_payment_days']==60 and start['values']['receivable_recovery_pct']==100
   assert start['current']['collection_policy']['opening_days']==30
   assert start['current']['collection_policy']['opening_start']==start['current']['baseline']['as_of']
   from app.api.v1.pgvector.finance import finance_dashboard
   dashboard=await finance_dashboard(from_date=None,to_date=None,session=tx,_claims=claims)
   outstanding=dashboard['customer_outstanding']
   assert outstanding==start['current']['baseline']['customer_outstanding']
   assert outstanding['total_outstanding']==start['current']['assumptions']['receivables']
   assert 0<=outstanding['overdue_outstanding']<=outstanding['total_outstanding']
   receipts=sum(r['opening_receivable_collections'] for r in start['current']['projection']['rows'])
   assert abs(receipts-outstanding['total_outstanding'])<.03

   v={**start['values'],'margin_pct':7.4325}
   changed=await preview(CalculationRequest(source_id=sid,values=v),session=tx,claims=claims)
   assert changed['assumptions']['survival_reserve_months']==5 and changed['assumptions']['margin_pct']==7.4325
   assert changed['projection']['rows'][0]['profit']>start['current']['projection']['rows'][0]['profit']
   saved=(await save(SaveRequest(source_id=sid,values=v,name='Temporary planning check',scenario_key=str(uuid4())),session=tx,claims=claims))['item']
   loaded=await load(UUID(saved['id']),session=tx,claims=claims)
   assert {k:value for k,value in loaded['outcome'].items() if k!='planning_review'}==changed
   assert loaded['current']==start['current'] and loaded['values']==v
   assert start==original
   # Explicit review may call AI; its output cannot change data without Apply.
   proposal=dict(summary='Review conditional changes against the accounting evidence.',assumptions_to_confirm=['Verify customer ageing and overhead classifications.'],changes=[
    dict(key='margin_pct',value=20,kind='target',reason='Unsupported margin expansion must be rejected.'),
    dict(key='revenue_growth_pct',value=5,kind='target',reason='Unsupported compound growth must be rejected.'),
    dict(key='monthly_salaries',value=0,kind='correction',reason='Invented salary correction must be rejected.'),
    dict(key='od_limit',value=4000000,kind='target',reason='Unarranged OD expansion must be rejected.'),
    dict(key='monthly_expenses',value=round(v['monthly_expenses']*.9,2),kind='target',reason='Review discretionary contracts before assuming ten percent savings.'),
    dict(key='client_payment_days',value=45,kind='target',reason='Negotiate terms and verify receipts before expecting forty-five-day collections.')])
   class FakeClient:
    def __init__(self,**kwargs):self.chat=SimpleNamespace(completions=SimpleNamespace(create=self.complete))
    async def __aenter__(self):return self
    async def __aexit__(self,*args):pass
    async def complete(self,**kwargs):return SimpleNamespace(choices=[SimpleNamespace(finish_reason='stop',message=SimpleNamespace(content=json.dumps(proposal)))])
   import openai
   from app.core.config import settings
   with patch.object(openai,'AsyncOpenAI',FakeClient),patch.object(settings,'OPENAI_API_KEY','test-only'):
    reviewed=await review(CalculationRequest(source_id=sid,values=v),session=tx,claims=claims)
   assert {c['key'] for c in reviewed['changes']}=={'monthly_expenses','client_payment_days'}
   assert reviewed['recommended_values']['margin_pct']==7.4325 and reviewed['recommended_values']['revenue_growth_pct']==0
   assert reviewed['outcome']['assumptions']['survival_reserve_months']==5
   assert (await load(UUID(saved['id']),session=tx,claims=claims))['values']==v
   assert loaded['outcome']['projection']['buckets']['additional_funding']==round(loaded['outcome']['projection']['buckets']['vendor_funding_gap']+loaded['outcome']['projection']['buckets']['survival_funding_gap'],2)
   for req in (CalculationRequest(source_id=uuid4(),values=v),):
    try:await preview(req,session=tx,claims=claims)
    except HTTPException as e:assert e.status_code==404
    else:raise AssertionError('Unknown source accepted')
   await session.execute(text("UPDATE finance.financial_scenarios SET assumptions=assumptions || '{\"deleted_at\":\"test\"}'::jsonb WHERE id=:id"),{'id':UUID(saved['id'])})
   try:await load(UUID(saved['id']),session=tx,claims=claims)
   except HTTPException as e:assert e.status_code==404
   else:raise AssertionError('Deleted what-if loaded')
   print({k:start['current']['projection']['buckets'][k] for k in ('reserve','additional_funding','first_redline_month','first_zero_month')})
  finally:await session.rollback()
  assert (await session.execute(text('SELECT count(*) FROM finance.financial_scenarios WHERE id=:id'),{'id':sid})).scalar_one()==0
 await close_pg_engine()
 print('Planning API passed: live baseline, six-month opening earmark and five-month floor, immutable current data, deterministic preview, save/reload, finance roles, missing-source and deleted-row rejection. All generated records rolled back.')
asyncio.run(main())
