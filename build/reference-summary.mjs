// Summarize the synthetic ten-browser workload even when a latency assertion failed.
// Never include generated project IDs, full request paths or filesystem details.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const input = process.argv[2] ?? "src/Host.Tests/bin/TestRuns/capacity-1.1/report.json";
const run = JSON.parse(readFileSync(input, "utf8"));
const { tag, dimensions, logical, schema } = run.environment;
assert.equal(tag, run.measuredTag, "Seed and measurement builds must match");
assert.equal(run.final.ledger, "3288001|34524001");
const { verifyMs, usableMs, batchesAfterCutoff } = run.restoreDrill;
const result = {
  tag, schema, logicalProcessors: logical, dimensions,
  ingestRowsPerSecond: run.ingest.rowsPerSecond,
  replayRowsPerSecond: run.replay.rowsPerSecond,
  firstPageNoCacheMs: run.firstPageNoCacheMs,
  firstPageAfterRestartMs: run.firstPageAfterRestartMs,
  restore: { verifyMs, usableMs, batchesAfterCutoff },
  conditions: {}, storageHighWater:run.storageHighWater, schedule:run.schedule,
  build:run.build, seedBuild:run.seedBuild, clients:run.clients,
};

function p95(values) {
  assert.ok(values.every(value => Number.isFinite(value) && value >= 0));
  return values.sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1];
}

for (const mode of ["uncached", "warm"]) {
  for (const [period, limitMs] of [["ninetyDays", 2000], ["threeYears", 5000]]) {
    for (const load of run.schedule?["idle","imports","backup","both"]:["idle","imports"]) {
      const key = [mode, period, load].join("-");
      const sample = run[key];
      assert.equal(sample.errors, 0, key);
      assert.equal(sample.paint.n, sample.pages.n, "Requires HARBOR_BROWSER_WAVE=1");
      assert.equal(sample.requests.length, sample.paint.n);
      assert.ok(sample.paint.n >= 30 && sample.runs.length >= 3);
      assert.equal(p95(sample.requests.map(page => page.elapsed)), sample.paint.p95);
      const phases = sample.requests.map(page => {
        const series = page.requests.filter(([route]) => route === "series");
        assert.equal(series.length, 1, "Expected one combined series response per page");
        const [, start, end] = series[0];
        return { start, duration: end - start, remainder: page.elapsed - end };
      });
      const entry = {
        limitMs, withinLimit: sample.paint.p95 <= limitMs, errors: sample.errors,
        pageMs: sample.paint, waveP95Ms: sample.runs.map(wave => wave.p95),
        seriesStartP95Ms: p95(phases.map(p => p.start)),
        seriesRequestP95Ms: p95(phases.map(p => p.duration)),
        remainderP95Ms: p95(phases.map(p => p.remainder)),
        walBytes: sample.walBytes,
        ...(run.schedule?{dataReadyP95Ms:p95(sample.requests.map(p=>p.data)),
        harnessP95Ms:p95(sample.requests.map(p=>p.harnessMs)),
        longTasks:sample.requests.flatMap(p=>p.longTasks).length,
        raw:sample.requests.map(({elapsed,data,harnessMs,requests})=>[data,elapsed,harnessMs,
          ...requests.find(r=>r[0]==="series").slice(1)])}:{}),
      };
      if(sample.uploads)entry.uploadMs=sample.uploads;
      if (load === "both"||load==="backup"||!run.schedule&&load==="imports") {
        const backup = run[key + "-backup"];
        assert.equal(backup.stage, "complete");
        entry.backup = {
          bytes: Number(backup.bytes), queueMs: Math.round(backup.queueMs),
          elapsedMs: Math.round(backup.elapsedMs), overlap: backup.overlap,
        };
      }
      result.conditions[key] = entry;
    }
  }
}
console.log(JSON.stringify(result, null, 2));
