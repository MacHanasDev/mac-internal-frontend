import assert from "node:assert/strict";
import ts from "typescript";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../lib/finance-projections.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { latestProjectionOutlooks, projectionScenarioKey, projectionInputs } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);
const run = (id, name, day, key, analysis = {}) => ({ id, scenario_name: name, created_at: `2026-12-${String(day).padStart(2, "0")}T10:00:00Z`, assumptions: { kind: "ai_projection_v1", scenario_key: key, analysis } });

const old = run("old", " Scenario   One ", 1);
const latest = run("latest", "Scenario One renamed", 8, projectionScenarioKey(old));
const second = run("second", "Different scenario", 2, "second-key");
assert.deepEqual(latestProjectionOutlooks([old, second, latest]).map(x => x.id), ["latest", "second"]);
assert.deepEqual(latestProjectionOutlooks([old, run("legacy-new", "scenario one", 3)]).map(x => x.id), ["legacy-new"]);
assert.equal(latestProjectionOutlooks([run("a", "Same name", 1, "a"), run("b", "Same name", 2, "b")]).length, 2);
assert.equal(latestProjectionOutlooks([run("no-result", "Incomplete", 1, undefined, null), { ...old, assumptions: { kind: "cash_balance_override_v1", analysis: {} } }]).length, 0);
assert.equal(latestProjectionOutlooks([{ ...latest, assumptions: { ...latest.assumptions, deleted_at: "2026-12-08T12:00:00Z" } }, second]).length, 1);

// A frequently rerun scenario cannot evict a different scenario's latest outlook.
const runs = Array.from({ length: 70 }, (_, i) => ({ ...latest, id: `rerun-${i}`, created_at: new Date(Date.UTC(2026, 11, 1, 0, i)).toISOString() }));
assert.deepEqual(latestProjectionOutlooks([...runs, second]).map(x => x.id), ["second", "rerun-69"]);
const snapshot = JSON.stringify(runs);
latestProjectionOutlooks(runs);
assert.equal(JSON.stringify(runs), snapshot);
const split = projectionInputs({ monthly_expenses: 100, expense_reduction_pct: 20 }, { expense_split: { salaries: 80, total: 100 } });
assert.equal(split.monthly_salaries, 80);
assert.equal(split.monthly_expenses, 20);
assert.equal(split.salary_reduction_pct, 20);
assert.equal(split.survival_reserve_months, 5);
assert.equal(split.client_payment_days, 75);
assert.equal(split.od_limit, 2000000);
console.log("Saved outlook checks passed: latest per scenario, rename continuity, legacy runs, separate same-name scenarios, incomplete results, 70 reruns and immutable snapshots.");
