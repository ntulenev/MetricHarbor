import test from "node:test";
import assert from "node:assert/strict";
import {assignment, comparisonCases, peakOverlap, readings, scenarios, summarize, workloadCases} from "../../build/usage-values.mjs";
import {p95} from "../../build/capacity-controls.mjs";
import {trials} from "../../build/viewer-trials.mjs";
import {aggregateCounters} from "../../build/reporting-probe.mjs";
import {mkdirSync, mkdtempSync, writeFileSync} from "node:fs";
import {join} from "node:path";

test("workload diagnostics can repeat one unchanged staggered condition without altering the matrix",()=>{
  const before=structuredClone(scenarios);
  const flags=["--workload-review"], extra="--also=staggered-both";
  const bursts=scenarios.filter(s=>s.name.startsWith("burst-"));
  assert.equal(bursts.length,5);
  assert.deepEqual(workloadCases(flags),bursts);
  assert.deepEqual(workloadCases([...flags,extra]),[...bursts,scenarios.find(s=>s.name==="staggered-both")]);
  assert.throws(()=>workloadCases([extra]));
  for(const name of ["","burst-idle","mixed","staggered-unknown"])assert.throws(()=>workloadCases([...flags,"--also="+name]));
  assert.throws(()=>workloadCases([...flags,extra,extra]));
  assert.deepEqual(scenarios,before);
});

test("viewer comparisons reverse order and reject duplicate or modified candidate builds", async () => {
  const home = "src/Host.Tests/bin/TestRuns";
  mkdirSync(home, {recursive:true});
  const root = mkdtempSync(join(home, "viewer-order-"));
  const dirs = ["control", "startup", "read"].map(name => {
    const dir = join(root, name);
    mkdirSync(join(dir, "wwwroot"), {recursive:true});
    writeFileSync(join(dir, "wwwroot/app.js"), name);
    writeFileSync(join(dir, "MetricHarbor.dll"), name);
    return dir;
  });
  const seed = join(dirs[0], "MetricHarbor.dll");
  assert.throws(() => trials(seed, [dirs[0]]), /Duplicate publish/);
  assert.throws(() => trials(seed, dirs.slice(1), true), /same UI/);
  const plan = trials(seed, dirs.slice(1));
  assert.deepEqual(plan.map(t => t.name), [
    "control-forward", "candidate1-forward", "candidate2-forward",
    "candidate2-reverse", "candidate1-reverse", "control-reverse"
  ]);
  writeFileSync(join(dirs[2], "wwwroot/app.js"), "changed");
  await assert.rejects(plan[2].verify(), /Publish changed/);
  writeFileSync(join(dirs[2], "wwwroot/app.js"), "startup");
  const same = trials(seed, dirs.slice(1), true);
  assert.equal(same.length, 4);
  assert.equal(same[0].hash, plan[1].hash);
  assert.equal(same[3].hash, same[0].hash);
});

const stats = values => ({n:values.length, p95:p95(values)});
test("runtime intervals preserve missing samples and distinguish an empty queue", () => {
  assert.deepEqual(aggregateCounters([]), {intervals:0, allocatedBytes:null, peakThreadQueue:null});
  const samples = [
    {metric:"dotnet.gc.heap.total_allocated", value:120},
    {metric:"dotnet.gc.heap.total_allocated", value:240},
    {metric:"dotnet.thread_pool.queue.length", value:0}
  ];
  assert.deepEqual(aggregateCounters(samples), {intervals:2, allocatedBytes:360, peakThreadQueue:0});
});

const example = name => scenarios.find(s => s.name === name);

test("paired history trials keep the full 24 plus one workload separate from the idle comparisons", () => {
  assert.deepEqual(comparisonCases(true), [example("mixed")]);
  assert.equal(comparisonCases(true)[0].waves, 20);
  assert.deepEqual(comparisonCases(true, true), [example("mixed")]);
  assert.deepEqual(comparisonCases(false, true), [...comparisonCases(false), example("mixed")]);
  assert.deepEqual(comparisonCases(false).map(s => s.name), ["normal","single","burst-idle","staggered-idle"]);
  assert.equal(scenarios.length, 13);
});

function samples(scenario) {
  return Array.from({length:scenario.waves * scenario.users}, (_, i) => {
    const wave = Math.floor(i / scenario.users);
    const target = assignment(scenario, i % scenario.users);
    const start = wave * 10000 + target.delay;
    const plots = target.range === "history" ? 4500 : 1500;
    return {...target, wave, start, end:start + plots, plots, data:plots - 10, seriesEnd:80};
  });
}

test("the largest mixed workload reserves exactly one of 25 viewers for history", () => {
  for (const scenario of scenarios) {
    assert.ok(scenario.users <= 25);
    const first = samples(scenario).filter(s => !s.wave);
    assert.equal(first.filter(s => s.range === "history").length,
      ["mixed", "single"].includes(scenario.name) ? 1 : 0);
    if (scenario.load === "sameProjectBoth") assert.ok(first.every(s => s.project === 0));
    assert.throws(() => assignment(scenario, scenario.users));
  }
  assert.equal(example("mixed").users, 25);
  assert.equal(example("single").users, 1);
});

test("calendar ranges include 90 daily and 24 monthly readings with leap day", () => {
  const daily = readings(0, "quarter", 1);
  assert.equal(daily.length, 90);
  assert.deepEqual(daily[0], ["2026-01-01", 24210]);
  assert.deepEqual(daily.at(-1), ["2026-03-31", 25990]);
  assert.deepEqual(readings(0, "quarter", 0), [["Total", 99000]]);
  const months = readings(0, "history", 1);
  assert.equal(months.length, 24);
  assert.deepEqual(months[13], ["2028-02-01 – 2028-02-29", 1151590]);
  assert.equal(months.at(-1)[0], "2028-12-01 – 2028-12-31");
});

test("a failing historical reader cannot hide behind 24 fast readers", () => {
  const scenario = example("mixed");
  const batch = samples(scenario);
  const review = () => summarize(scenario, batch, [], [], stats).metrics;
  assert.equal(review().history.outcome, "pass");
  for (const item of batch.filter(s => s.range === "history").slice(-2)) {
    item.end = item.start + (item.plots = 5100);
  }
  const metrics = review();
  assert.equal(metrics.quarter.plots.n, 480);
  assert.equal(metrics.quarter.outcome, "pass");
  assert.equal(metrics.history.plots.n, 20);
  assert.equal(metrics.history.outcome, "fail");
  assert.equal(metrics.history.latePlots, 2);
});

test("missing and duplicate readers and invalid browser marks invalidate a wave", () => {
  const scenario = example("burst-idle");
  const batch = samples(scenario);
  const review = () => summarize(scenario, batch, [], [], stats);
  assert.equal(review().metrics.quarter.outcome, "pass");
  batch[1].seriesEnd = 2000;
  assert.throws(review);
  batch[1] = batch[0];
  assert.throws(review);
  batch.pop();
  assert.throws(review);
});

test("coverage requires real concurrent opens and measured overlapping work", () => {
  assert.equal(peakOverlap([{start:0, end:10}, {start:10, end:15}]), 1);
  const scenario = example("burst-sameProjectBoth");
  const batch = samples(scenario);
  const span = {start:0, end:100, project:0};
  const review = backup => summarize(scenario, batch, [span], [backup], stats).metrics.quarter;
  assert.equal(review(span).outcome, "pass");
  assert.equal(review({...span, project:1}).outcome, "inconclusive");
  assert.equal(review({...span, start:100, end:200}).outcome, "inconclusive");
  const staggered = example("staggered-idle");
  const reads = samples(staggered);
  assert.equal(summarize(staggered, reads, [], [], stats).metrics.quarter.outcome, "pass");
  assert.equal(summarize(example("burst-idle"), reads, [], [], stats).metrics.quarter.outcome, "inconclusive");
});
