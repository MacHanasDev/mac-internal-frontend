"""Integration roundtrip in a rolled-back transaction; never alters a real outlook."""
import asyncio,copy,inspect,json,os,runpy,sys
from pathlib import Path
from uuid import UUID,uuid4
backend=Path(__file__).resolve().parents[2]/'Macproc-backend-final'
os.chdir(backend);sys.path.insert(0,str(backend))
from sqlalchemy import text
from fastapi import HTTPException
from app.core.pg_database import get_pg_session_factory,close_pg_engine
from app.api.v1.pgvector.finance import _require_finance_access,create_financial_scenario,ScenarioPayload
from app.api.v1.pgvector.finance_projection_levers import _store,get_profitability_levers,calculate_profitability_levers,save_profitability_levers,suggest_profitability_levers,LeverRequest
from app.services.finance_profitability_levers import baseline_levers,source_fingerprint,evaluate_levers

class NoCommit:
    def __init__(self,session):self.session=session
    async def execute(self,*args,**kwargs):return await self.session.execute(*args,**kwargs)
    async def commit(self):pass

async def main():
    fixture=runpy.run_path(str(Path(__file__).with_name('profitability-levers-model.py')))['fixture']
    analysis=fixture();baseline=copy.deepcopy(analysis)
    claims=_require_finance_access(claims={'sub':'prashanthbr@machanas.com'})
    for fn in (get_profitability_levers,calculate_profitability_levers,save_profitability_levers,suggest_profitability_levers):
        assert inspect.signature(fn).parameters['claims'].default.dependency is _require_finance_access
    async with get_pg_session_factory()() as session:
        isolated=NoCommit(session)
        try:
            row=(await create_financial_scenario(ScenarioPayload(scenario_name=f'Lever test {uuid4()}',assumptions={'kind':'ai_projection_v1','analysis':analysis}),session=isolated,claims=claims))['item']
            scenario_id=UUID(row['id']);fingerprint=source_fingerprint(analysis)
            values=baseline_levers(analysis).model_dump()
            assert (await get_profitability_levers(scenario_id,session=isolated,claims=claims))['plan'] is None
            plan=dict(schema_version=1,calibration_version=2,source_id=str(scenario_id),source_fingerprint=fingerprint,values=values,suggested_values=values,generated_at='2026-12-09T00:00:00Z',evaluation=evaluate_levers(analysis,values))
            await _store(isolated,scenario_id,plan)
            changed={**values,'margin_pct':60}
            request=LeverRequest(values=changed,source_fingerprint=fingerprint)
            result=await calculate_profitability_levers(scenario_id,request,session=isolated,claims=claims)
            assert result['summary']['first_month_profit']==result['baseline_summary']['first_month_profit']+10
            assert (await get_profitability_levers(scenario_id,session=isolated,claims=claims))['plan']['values']==values
            saved=(await save_profitability_levers(scenario_id,request,session=isolated,claims=claims))['plan']
            loaded=(await get_profitability_levers(scenario_id,session=isolated,claims=claims))['plan']
            assert loaded['values']==saved['values']==changed
            assert loaded['suggested_values']==values
            assert loaded['generated_at']==plan['generated_at']
            actual=(await session.execute(text('SELECT assumptions,created_at FROM finance.financial_scenarios WHERE id=:id'),{'id':scenario_id})).mappings().one()
            assert actual['assumptions']['analysis']==baseline
            assert actual['created_at'].isoformat()==row['created_at']
            try:
                await calculate_profitability_levers(scenario_id,LeverRequest(values=values,source_fingerprint='0'*64),session=isolated,claims=claims)
            except HTTPException as error:
                assert error.status_code==409
            else:raise AssertionError('Stale source accepted')
            await session.execute(text("UPDATE finance.financial_scenarios SET assumptions=assumptions || '{\"deleted_at\":\"test\"}'::jsonb WHERE id=:id"),{'id':scenario_id})
            try:
                await get_profitability_levers(scenario_id,session=isolated,claims=claims)
            except HTTPException as error:
                assert error.status_code==404
            else:raise AssertionError('Deleted source exposed')
        finally:
            await session.rollback()
        assert (await session.execute(text('SELECT count(*) FROM finance.financial_scenarios WHERE id=:id'),{'id':scenario_id})).scalar_one()==0
    await close_pg_engine()
    print('Lever API passed: finance authorization, read-only deterministic calculation, save/reopen custom values, retained AI defaults, unchanged baseline/date, stale-source rejection and deleted-source protection. All fixtures rolled back.')
asyncio.run(main())
