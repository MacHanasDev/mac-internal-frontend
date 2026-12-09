"""Integration checks using isolated scenario fixtures in one rolled-back transaction.

Run with the companion backend virtualenv. No fixture or mutation is committed.
"""
import asyncio
import inspect
import os
from pathlib import Path
import sys
from uuid import UUID, uuid4

backend = Path(__file__).resolve().parents[2] / 'Macproc-backend-final'
os.chdir(backend)
sys.path.insert(0, str(backend))
from fastapi import HTTPException
from sqlalchemy import text
from app.core.pg_database import get_pg_session_factory, close_pg_engine
from app.api.v1.pgvector.finance import (
    _require_finance_access, ScenarioPayload, ScenarioRenamePayload,
    create_financial_scenario, list_financial_scenarios, rename_financial_scenario,
    delete_financial_scenario, restore_financial_scenario,
)


class TransactionOnlySession:
    def __init__(self, session):
        self.session = session

    async def execute(self, *args, **kwargs):
        return await self.session.execute(*args, **kwargs)

    async def commit(self):
        pass  # Keep handler changes inside the test transaction for rollback.


async def expect_http(code, call):
    try:
        await call
    except HTTPException as error:
        assert error.status_code == code, (error.status_code, code)
    else:
        raise AssertionError(f'Expected HTTP {code}')


async def main():
    claims = _require_finance_access(claims={'sub': 'prashanthbr@machanas.com'})
    for handler in (rename_financial_scenario, delete_financial_scenario, restore_financial_scenario):
        assert inspect.signature(handler).parameters['_claims'].default.dependency is _require_finance_access
    try:
        _require_finance_access(claims={'roles': ['HR_ADMIN']})
    except HTTPException as error:
        assert error.status_code == 403
    else:
        raise AssertionError('Finance role restriction was lost')

    token = uuid4().hex
    name = f'Scenario management check {token}'
    inputs = {'kind': 'ai_projection_v1', 'prompt': 'Isolated test goal', 'parameters': {'monthly_expenses': 611046.09}, 'analysis': {'projection': {'ending_cash': 123456.78}, 'debt_schedule': {'personal_interest_monthly': 7000}}}
    ids = []
    async with get_pg_session_factory()() as session:
        test_session = TransactionOnlySession(session)
        try:
            for _ in range(2):
                item = (await create_financial_scenario(ScenarioPayload(scenario_name=name, assumptions=inputs), session=test_session, claims=claims))['item']
                ids.append(UUID(item['id']))
            original_key = item['assumptions']['scenario_key']
            separate = (await create_financial_scenario(ScenarioPayload(scenario_name=name, assumptions={**inputs, 'scenario_key': f'separate-{token}'}), session=test_session, claims=claims))['item']
            ids.append(UUID(separate['id']))
            cash = (await create_financial_scenario(ScenarioPayload(scenario_name=f'Cash check {token}', assumptions={'kind': 'cash_balance_override_v1'}), session=test_session, claims=claims))['item']
            ids.append(UUID(cash['id']))
            before = (await session.execute(text('SELECT id, created_at, assumptions FROM finance.financial_scenarios WHERE id = :id'), {'id': ids[0]})).mappings().one()

            renamed = await rename_financial_scenario(ids[0], ScenarioRenamePayload(scenario_name=f'  Renamed {token}  '), session=test_session, _claims=claims)
            assert renamed['total'] == 2
            assert all(row['scenario_name'] == f'Renamed {token}' for row in renamed['items'])
            assert all(row['assumptions']['analysis'] == inputs['analysis'] for row in renamed['items'])
            assert all(row['assumptions']['parameters'] == inputs['parameters'] for row in renamed['items'])
            after = (await session.execute(text('SELECT created_at, assumptions FROM finance.financial_scenarios WHERE id = :id'), {'id': ids[0]})).mappings().one()
            assert before['created_at'] == after['created_at']
            assert after['assumptions']['scenario_key'] == original_key
            assert (await session.execute(text('SELECT scenario_name FROM finance.financial_scenarios WHERE id = :id'), {'id': ids[2]})).scalar_one() == name
            await expect_http(400, rename_financial_scenario(ids[0], ScenarioRenamePayload(scenario_name='   '), session=test_session, _claims=claims))
            await expect_http(404, delete_financial_scenario(ids[3], session=test_session, _claims=claims))
            await expect_http(404, rename_financial_scenario(uuid4(), ScenarioRenamePayload(scenario_name='Missing'), session=test_session, _claims=claims))

            await delete_financial_scenario(ids[1], session=test_session, _claims=claims)
            for latest in (False, True):
                listed = await list_financial_scenarios(latest_outlooks=latest, include_scenario_id=ids[0], session=test_session, _claims=claims)
                assert not {str(ids[0]), str(ids[1])}.intersection(row['id'] for row in listed['items'])
            await expect_http(404, rename_financial_scenario(ids[0], ScenarioRenamePayload(scenario_name='Hidden'), session=test_session, _claims=claims))
            await expect_http(409, create_financial_scenario(ScenarioPayload(scenario_name=name, assumptions={**inputs, 'scenario_key': original_key}), session=test_session, claims=claims))
            assert not (await session.execute(text("SELECT assumptions->>'deleted_at' FROM finance.financial_scenarios WHERE id = :id"), {'id': ids[2]})).scalar_one()

            restored = await restore_financial_scenario(ids[0], session=test_session, _claims=claims)
            assert restored['total'] == 2
            assert all(not row['assumptions'].get('deleted_at') for row in restored['items'])
            assert all(row['assumptions']['analysis'] == inputs['analysis'] for row in restored['items'])
            listed = await list_financial_scenarios(latest_outlooks=True, session=test_session, _claims=claims)
            assert len({str(ids[0]), str(ids[1])}.intersection(row['id'] for row in listed['items'])) == 1
        finally:
            await session.rollback()
        for fixture_id in ids:
            assert (await session.execute(text('SELECT count(*) FROM finance.financial_scenarios WHERE id = :id'), {'id': fixture_id})).scalar_one() == 0
    await close_pg_engine()
    print('Scenario management passed: finance access, multi-run rename, unchanged forecasts/dates, separate identities, validation, reversible delete, hidden deep links, stale-save rejection and restore. All fixtures rolled back.')


asyncio.run(main())
