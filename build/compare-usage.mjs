// Offline comparison only. Keep the raw goal and coverage outcomes in the source report.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {p95} from "./capacity-controls.mjs";
import {peakReaders, ranges, scenarios, summarize} from "./usage-values.mjs";

const read = file => JSON.parse(readFileSync(file, "utf8"));
const baseline = read(new URL("./usage-baseline.json", import.meta.url));
const timer = values => ({n:values.length, p95:Math.round(p95(values))});

function measurements(report) {
  assert.equal(report.usageReconciled, true, "Unreconciled run");
  assert.equal(report.fixture, "distinct-v2");
  assert.equal(report.diagnostic.profile, "usage");
  assert.ok(!report.viewerTrials && Number.isFinite(report.usagePlan.timeOrigin));
  assert.equal(report.usagePlan.readers, peakReaders);
  assert.deepEqual(report.usagePlan.ranges, ranges);
  assert.deepEqual(report.usagePlan.scenarios, scenarios);
  const rows = {};
  const outcomes = {pass:0, fail:0, inconclusive:0};
  for (const mode of ["cached", "bypass"]) {
    for (const scenario of scenarios) {
      const key = mode + "-" + scenario.name;
      const {samples, imports, backups} = report[key];
      const {metrics} = summarize(scenario, samples, imports, backups, timer);
      for (const [range, m] of Object.entries(metrics)) {
        const name = key + "/" + range;
        assert.equal(m.data.n, baseline[name].n, name);
        rows[name] = {data:m.data.p95, plots:m.plots.p95, coverage:m.coverage};
        outcomes[m.outcome]++;
      }
    }
  }
  assert.deepEqual(outcomes, report.usageOutcomes, "Raw samples disagree with recorded outcomes");
  assert.equal(Object.keys(rows).length, Object.keys(baseline).length);
  return rows;
}

export function compareUsage(reports) {
  assert.ok(reports.length === 1 || reports.length === 2, "Supply one report.json and optionally an independent repeat");
  const runs = reports.map(measurements);
  if (reports.length === 2) {
    const [first, repeat] = reports;
    assert.notEqual(first.usagePlan.timeOrigin, repeat.usagePlan.timeOrigin, "Duplicate run");
    assert.ok(first.build.sha256 && first.build.sha256 === repeat.build.sha256, "Different builds");
    assert.equal(first.usagePlan.browser, repeat.usagePlan.browser, "Different browser versions");
  }
  const results = [];
  for (const [name, reference] of Object.entries(baseline)) {
    for (const metric of ["data", "plots"]) {
      const ms = reference[metric];
      const values = runs.map(run => run[name][metric]);
      const slow = values.filter(v => v - ms > 50 && 10 * v > 11 * ms).length;
      const status = !reference.coverage || !runs.every(run => run[name].coverage) ? "inconclusive" :
        slow === 2 ? "investigate" : slow ? "warning" : "within tolerance";
      results.push({name, metric, baseline:ms, current:values[0], repeat:values[1], status});
    }
  }
  return results;
}

if (process.argv[1]?.endsWith("compare-usage.mjs")) {
  const rows = compareUsage(process.argv.slice(2).map(read));
  console.table(rows);
  if (rows.some(row => row.status === "investigate")) process.exitCode = 1;
  else if (rows.some(row => row.status === "warning")) process.exitCode = 2;
  if (rows.some(row => row.status === "inconclusive")) console.warn("Incomplete coverage. See inconclusive rows.");
}
