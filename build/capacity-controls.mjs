import assert from "node:assert/strict";
import {createHash, randomBytes} from "node:crypto";
import {readFileSync} from "node:fs";
import {assessment, intersections} from "./reference-values.mjs";

export const readers = 10;
const cadence = 1000;
export const sentinels = [
  "uncached-ninetyDays-idle","warm-ninetyDays-imports","uncached-ninetyDays-both",
  "uncached-threeYears-sameProjectBoth","uncached-ninetyDays-backup"
];

export function schedule({attempts, repetitions, backups, shared, fullBrowser, seed = randomBytes(8).toString("hex")}) {
  assert.match(seed, /^[a-zA-Z0-9_-]{1,48}$/);
  for (const n of [attempts, repetitions]) assert.ok(Number.isSafeInteger(n) && n > 0);
  assert.ok(!shared || (backups && fullBrowser), "Shared load requires browser and backup waves");
  // Sorting by a seeded digest gives the same order across Node versions and keeps
  // the original eight scenarios in place when the two contention cases are added.
  function order(values) {
    const key = value => createHash("sha256").update(seed + JSON.stringify(value)).digest("hex");
    return values.sort((a,b) => key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);
  }
  const loads = backups ? ["idle","imports","backup","both"] : ["idle","imports"];
  const scenarios = order([0,1].flatMap(i => loads.map(load => [i,load])));
  if (shared) scenarios.push([0,"sameProjectBoth"],[1,"sameProjectBoth"]);
  return {seed, modes:order([true,false]), scenarios, attempts, repetitions, shared};
}

export function evidenceIdentity(build, seedBuild, tag, measuredTag) {
  if(tag!==undefined || measuredTag!==undefined) {
    assert.ok(tag && measuredTag,"Missing version");
    assert.equal(tag, measuredTag, "Seed and measurement versions differ");
  }
  assert.ok(build.manifest?.sha256 && seedBuild.manifest?.sha256, "Missing manifest");
  assert.equal(build.manifest.sha256, seedBuild.manifest.sha256, "Seed and measured artifacts differ");
  assert.equal(build.sha256, seedBuild.sha256, "Executable changed after seed");
}

// One in-flight write at most. Keep the original clock even after a late response.
// Coalesce overdue ticks into the current slot instead of replaying a burst.
export async function pacedWriter(ticks, sleep, stopped, write) {
  const origin=ticks();
  let slot=0;
  while(!stopped()){
    const remaining=origin+slot*cadence-ticks();
    if(remaining>0){
      await sleep(Math.ceil(remaining));
      continue;
    }
    const start=ticks();
    slot=Math.max(slot,Math.floor((start-origin)/cadence));
    await write(start,slot++);
  }
}

export function writerStats(imports, stop) {
  if (!imports.length) return null;
  const start = imports[0].start;
  const elapsed = Math.max(stop, imports.at(-1).end) - start;
  assert.ok(elapsed > 0);
  const completed = imports.filter(x => x.end <= stop).length;
  return {count:imports.length, completedBeforeStop:completed, rows:imports.length * 20,
    elapsedMs:Math.round(elapsed), rowsPerSecond:Math.round(imports.length * 20 * 1000 / elapsed),
    missedTicks:Math.max(0, Math.ceil((stop - start) / cadence) - imports.length),
    starts:imports.map(x => Math.round(x.start-start)), ends:imports.map(x => Math.round(x.end-start))};
}

export function p95(values) {
  assert.ok(values.length && values.every(value => Number.isFinite(value) && value >= 0), "Invalid timing");
  return values.toSorted((a,b)=>a-b)[Math.ceil(values.length * 0.95)-1];
}

export function checkWaves(sample, plan, key) {
  const {attempts,repetitions} = plan;
  const {waves,requests,activity,errors} = sample;
  assert.equal(errors,0);
  assert.equal(waves.length,attempts * repetitions);
  assert.equal(requests.length,readers * waves.length);
  const load = key.split("-").at(-1);
  let previous = -1;
  for (const [index,wave] of waves.entries()) {
    assert.equal(wave.index,index);
    assert.ok(wave.start >= previous && wave.end >= wave.start && wave.checked >= wave.end);
    previous = wave.checked;
    const batch = requests.filter(r=>r.wave===index);
    assert.deepEqual(batch.map(r=>r.slot).sort((a,b)=>a-b),Array.from({length:readers},(_,n)=>n),
      "Missing or duplicate reader slot");
    for (const page of batch) {
      assert.equal(page.project, load==="sameProjectBoth" ? 0 : page.slot);
      assert.equal(page.board, key.includes("threeYears") ? 1 : 0);
      assert.ok(Number.isFinite(page.start) && page.start >= wave.start && page.end <= wave.end + 1);
      assert.ok(Math.abs(page.end-page.start-page.elapsed)<1);
      const series = page.requests.filter(r=>r[0]==="series");
      assert.equal(series.length,1);
      const [,begin,end] = series[0];
      assert.ok([begin,end,page.data,page.elapsed].every(Number.isFinite) &&
        begin >= 0 && end>=begin && page.data>=end && page.elapsed>=page.data, "Invalid browser marks");
    }
    assert.equal(wave.plotP95,p95(batch.map(x=>x.elapsed)));
  }
  const overlaps = intersections(requests,activity.imports,activity.backupWorkers);
  assert.deepEqual(overlaps,sample.overlaps);
  if(sample.runs){
    assert.equal(sample.runs.length,repetitions);
    for(const [index,trial] of sample.runs.entries()){
      const batch=requests.filter(r=>Math.floor(r.wave/attempts)===index);
      assert.equal(trial.n,batch.length);
      assert.equal(trial.p95,p95(batch.map(r=>r.elapsed)));
    }
    assert.equal(sample.dataReady.p95,p95(requests.map(r=>r.data)));
    assert.equal(sample.paint.p95,p95(requests.map(r=>r.elapsed)));
    assert.equal(sample.pages.p95,sample.paint.p95);
  }
  if (load==="sameProjectBoth")
    assert.ok([...activity.imports,...activity.backupWorkers].every(x=>x.project===0));
  const result = assessment(load,key.includes("threeYears") ? 5000 : 2000,
    p95(requests.map(x=>x.data)),p95(requests.map(x=>x.elapsed)),errors,overlaps,requests.length);
  return result;
}

// Archived public summaries lack slots and raw worker intervals. Recompute all
// available checks without claiming to reconstruct either missing dimension.
export function auditArchive(run) {
  evidenceIdentity(run.build,run.seedBuild);
  assert.equal(run.fixture,"distinct-v2");
  assert.equal(run.ledger,"3288001|295781904001");
  assert.equal(run.clients.browsers,readers);
  assert.equal(run.schedule.repetitions,3);
  assert.equal(run.schedule.attempts,3);
  const result = [];
  for (const cache of ["uncached","warm"]) for (const period of ["ninetyDays","threeYears"]) {
    const loads = ["idle","imports","backup","both"];
    if (run.schedule.shared) loads.push("sameProjectBoth");
    for (const load of loads) {
      const key = [cache,period,load].join("-");
      const c = (load==="sameProjectBoth" ? run.sharedConditions : run.conditions)[key];
      const limit = period==="threeYears" ? 5000 : 2000;
      assert.equal(c.limitMs,limit);
      assert.equal(c.raw.length,90);
      assert.equal(c.resources.length,90);
      assert.equal(c.errors,0);
      for (const [i,[data,plots,,start,end]] of c.raw.entries()) {
        assert.ok(plots>=data && data>=end && end>=start && start>=0,"Invalid browser marks");
        const series = c.resources[i].filter(r=>r[0]==="series");
        assert.deepEqual(series,[["series",start,end]]);
      }
      const data=p95(c.raw.map(v=>v[0])), plots=p95(c.raw.map(v=>v[1]));
      const gate=assessment(load,limit,data,plots,c.errors,c.overlaps,c.raw.length);
      assert.equal(c.dataReadyP95Ms,data);
      assert.equal(c.pageMs.p95,plots);
      assert.equal(c.late.length,c.raw.filter(v=>v[1]>limit).length);
      assert.deepEqual(c.waveP95Ms,[0,30,60].map(i=>p95(c.raw.slice(i,i+30).map(v=>v[1]))));
      assert.equal(gate.coverage,c.coverage);
      assert.equal(gate.outcome,c.outcome);
      result.push({key,data,plots,...gate});
    }
  }
  assert.equal(result.length,Object.keys(run.conditions).length + Object.keys(run.sharedConditions??{}).length);
  return result;
}

export function archivedRuns() {
  return [4,5].flatMap(rc=>["","-run2","-run3"].map(suffix=>{
    const file = "docs/capacity-2.3.0-rc."+rc+suffix+".json";
    const run = JSON.parse(readFileSync(file,"utf8"));
    assert.equal(run.tag,"v2.3.0-rc."+rc);
    assert.equal(!!run.schedule.shared,rc===5);
    return {file,conditions:auditArchive(run)};
  }));
}
