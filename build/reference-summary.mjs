// Summarize the synthetic ten-browser workload even when a latency assertion failed.
// Never include generated project IDs, full request paths or filesystem details.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import {expectedLedger,assessment,intersections} from "./reference-values.mjs";
import { dirname, join } from "node:path";
import {checkWaves, schedule, evidenceIdentity} from "./capacity-controls.mjs";

const input = process.argv[2] ?? "src/Host.Tests/bin/TestRuns/capacity-1.1/report.json";
const run = JSON.parse(readFileSync(input, "utf8"));
assert.ok(!run.diagnostic,"Diagnostic trials cannot qualify a release");
const { tag, dimensions, logical, schema } = run.environment;
assert.equal(tag, run.measuredTag, "Seed and measurement versions must match");
if(run.fixture==="distinct-v2"){
  assert.equal(run.final.ledger,expectedLedger(1));
  assert.equal(run.build.manifest.sha256,run.seedBuild.manifest.sha256,"Seed and measured artifacts differ");
  assert.ok(run.restoreDrill.excludedMarker&&run.restoreDrill.batchesAfterCutoff>0);
}else assert.equal(run.final.ledger,"3288001|34524001");
const { verifyMs, usableMs, batchesAfterCutoff } = run.restoreDrill;
if(run.schedule?.seed){
  evidenceIdentity(run.build,run.seedBuild,tag,run.measuredTag);
  assert.deepEqual(run.schedule,schedule({...run.schedule,fullBrowser:true,backups:true}));
  assert.equal(run.clients.browsers,10);
  assert.equal(run.schedule.attempts,3);
  assert.equal(run.schedule.repetitions,3);
  assert.ok(run.harness?.sha256 && run.liveHost?.postgresImage);
}
const result = {
  tag, schema, logicalProcessors: logical, dimensions,
  host:Object.fromEntries(["cpu","os","node","parallelism","totalMemory","runtime","postgres","postgresImage",
    "databaseConfig","databaseLimits","volume"].map(name=>[name,run.environment[name]])),
  relations:{seed:run.relations,afterCorrections:run.final.relations},variety:run.variety,
  ingestRowsPerSecond: run.ingest.rowsPerSecond,
  replayRowsPerSecond: run.replay.rowsPerSecond,
  firstPageNoCacheMs: run.firstPageNoCacheMs,
  firstPageAfterRestartMs: run.firstPageAfterRestartMs,
  fixture:run.fixture, ledger:run.final.ledger,
  restore: { verifyMs, usableMs, batchesAfterCutoff, excludedMarker:run.restoreDrill.excludedMarker },
  conditions: {}, storageHighWater:run.storageHighWater, schedule:run.schedule,
  build:run.build, seedBuild:run.seedBuild, clients:run.clients,
  harness:run.harness,seedHarness:run.seedHarness,liveHost:run.liveHost,firstTouch:run.firstTouch,
  monthlyAggregation:run.monthlyAggregation,
  counters:process.argv.includes("--counters") ? {
    uncached:counterSamples("disabled.csv"), warm:counterSamples("warm.csv")
  } : undefined,
};

// Keep only known numeric series. Never copy timestamps, command text or route labels.
function counterSamples(file) {
  const values = {};
  const data = readFileSync(join(dirname(input),file),"utf8").trim().split(/\r?\n/);
  for (const line of data.slice(1)) {
    const [,provider,name,,raw] = line.split(",");
    const value = Number(raw);
    if (!raw || !Number.isFinite(value)) continue;
    if (provider === "System.Runtime" &&
        /^dotnet\.(process\.(cpu\.time|memory\.working_set)|gc\.(collections|heap\.total_allocated)) /.test(name) ||
        provider === "MetricHarbor" &&
        (/^harbor\.(locks|database|pool) \(ms\)\[Percentile=95\]$/.test(name) ||
         /^harbor\.series\.cache \(Count \/ 1 sec\)\[outcome=[a-z]+\]$/.test(name))) {
      (values[name] ??= []).push(value);
    }
  }
  assert.ok(values["dotnet.process.memory.working_set (By)"]?.length, file);
  return values;
}

function p95(values) {
  assert.ok(values.every(value => Number.isFinite(value) && value >= 0));
  return values.sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1];
}

const loads=run.schedule?["idle","imports","backup","both"]:["idle","imports"];
if(run.schedule?.shared){
  loads.push("sameProjectBoth");
  result.sharedConditions={};
}
for (const mode of ["uncached", "warm"]) {
  for (const [period, limitMs] of [["ninetyDays", 2000], ["threeYears", 5000]]) {
    for (const load of loads) {
      const key = [mode, period, load].join("-");
      const sample = run[key];
      if(run.schedule?.seed)checkWaves(sample,run.schedule,key);
      assert.equal(sample.errors, 0, key);
      if(sample.activity){
        const {imports,backupWorkers}=sample.activity;
        assert.deepEqual(intersections(sample.requests,imports,backupWorkers),sample.overlaps,key);
        assert.equal(p95(sample.requests.map(page=>page.data)),sample.dataReady.p95,key);
        if(load==="sameProjectBoth"){
          assert.equal(sample.requests.length,run.schedule.repetitions*run.schedule.attempts*run.clients.browsers);
          assert.ok([...sample.requests,...imports,...backupWorkers].every(v=>v.project===0),key);
        }
      }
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
        waves:sample.waves,writer:sample.writer,slots:sample.waves?sample.requests.map(r=>[r.wave,r.slot]):undefined,
        hostBusyPercent:sample.hostBusyPercent, overlaps:sample.overlaps,
        limitMs, errors:sample.errors,
        ...(sample.dataReady?assessment(load,limitMs,sample.dataReady.p95,sample.paint.p95,
          sample.errors,sample.overlaps,sample.requests.length):{withinLimit:sample.paint.p95<=limitMs}),
        pageMs: sample.paint, waveP95Ms: sample.runs.map(wave => wave.p95),
        seriesStartP95Ms: p95(phases.map(p => p.start)),
        seriesRequestP95Ms: p95(phases.map(p => p.duration)),
        remainderP95Ms: p95(phases.map(p => p.remainder)),
        walBytes: sample.walBytes,
        ...(run.schedule?{dataReadyP95Ms:p95(sample.requests.map(p=>p.data)),
        harnessP95Ms:p95(sample.requests.map(p=>p.harnessMs)),
        longTasks:sample.requests.flatMap(p=>p.longTasks).length,
        longTaskMs:sample.requests.map(p=>p.longTasks),
        heapBytes:sample.requests.map(p=>p.heap),
        ...(sample.dataReady?{
          documentEndP95Ms:p95(sample.requests.map(p=>p.documentEnd)),
          resources:sample.requests.map(p=>p.requests.map(([name,start,end])=>[
            ["me","projects","metrics","series"].includes(name)?name:"metadata",start,end])),
          late:sample.requests.filter(p=>p.data>limitMs||p.plots>limitMs).map(p=>({
            data:p.data,plots:p.plots,document:p.documentEnd,series:p.requests.find(r=>r[0]==="series").slice(1),
            longTasks:p.longTasks
          }))
        }:{}),
        seriesAppP95Ms:p95(sample.requests.map(p=>p.requests.find(r=>r[0]==="series")[4].app)),
        sqlCommands:sample.requests.map(p=>p.requests.reduce((sum,r)=>sum+Number(r[4].sql||0),0)),
        raw:sample.requests.map(({elapsed,data,harnessMs,requests})=>[data,elapsed,harnessMs,
          ...requests.find(r=>r[0]==="series").slice(1)])}:{}),
      };
      if(sample.uploads)entry.uploadMs=sample.uploads;
      if (load==="sameProjectBoth"||load === "both"||load==="backup"||!run.schedule&&load==="imports") {
        const backup = run[key + "-backup"];
        assert.equal(backup.stage, "complete");
        entry.backup = {
          bytes: Number(backup.bytes), queueMs: Math.round(backup.queueMs),
          elapsedMs: Math.round(backup.elapsedMs), overlap: backup.overlap,
        };
      }
      const destination=load==="sameProjectBoth"?result.sharedConditions:result.conditions;
      destination[key] = entry;
    }
  }
}
console.log(JSON.stringify(result, null, 2));
