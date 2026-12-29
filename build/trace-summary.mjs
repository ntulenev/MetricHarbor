import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import assert from "node:assert/strict";
import {checkWaves,evidenceIdentity,p95,schedule,sentinels} from "./capacity-controls.mjs";
import {expectedLedger} from "./reference-values.mjs";

const phases=["document","firstFetch","publication","continuation","dispatch","queued",
  "seriesStart","seriesDuration","afterResponse","render","data","plots","longestGap"];

function timing(samples) {
  const keys=["me","projects","publication","metrics","series"];
  const calls=route=>samples.map(s=>s.trace.calls.find(c=>c.route===route));
  return {
    p95:Object.fromEntries(phases.map(k=>[k,p95(samples.map(s=>s.trace.phases[k]))])),
    server:Object.fromEntries(keys.map(k=>[k,Object.fromEntries(["app","db","locks","pool","sql"]
      .map(field=>[field,p95(calls(k).map(c=>c.server[field]))]))])),
    hidden:samples.filter(s=>s.trace.events.some(e=>e[2]==="hidden")).length,
    gapsOver500:samples.filter(s=>s.trace.phases.longestGap>=500).length
  };
}

function extrema(values,key) {
  const v=values.map(x=>x[key]).filter(Number.isFinite);
  return v.length?Math.max(...v):null;
}

// The time window spans the opens, excluding post-wave table checks. Empty
// intervals are unobserved, which is materially different from zero waits.
export function correlate(telemetry,start,end) {
  const within=x=>Number.isFinite(x.at) && x.at>=start && x.at<=end;
  const host=telemetry.host.filter(within);
  const rows=telemetry.rows.filter(within);
  const db=rows.filter(x=>x.source==="postgres").map(x=>x.values);
  const os=rows.filter(x=>x.source==="windows").map(x=>x.values);
  const clocks=rows.filter(x=>x.source==="frequency").map(x=>x.values);
  const counters=telemetry.runtime.filter(within);
  const maxCounter=(name,tag)=>extrema(counters.filter(x=>x.metric===name && (!tag||x.tag===tag)),"value");
  const delta=k=>db.length>1&&Number.isFinite(db.at(-1)[k])&&Number.isFinite(db[0][k])?
    Math.round(db.at(-1)[k]-db[0][k]):null;
  return {hostSamples:host.length,databaseSamples:db.length,systemSamples:os.length,runtimeSamples:counters.length,
    peakBusy:extrema(host,"busy"),runnerLag:extrema(host,"lag"),peakQueue:extrema(os,"queue"),
    peakDiskQueue:extrema(os,"diskQueue"),peakDiskSeconds:extrema(os,"diskSec"),
    peakMHz:extrema(clocks,"mhz"),peakEffectivePercent:extrema(clocks,"effectivePercent"),
    blocked:extrema(db,"blocked"),ioWait:extrema(db,"ioWait"),statementMs:delta("statementMs"),
    walBytes:delta("wal"),readMs:delta("readMs"),writeMs:delta("writeMs"),checkpoints:delta("checkpoints"),
    runtimeQueue:maxCounter("dotnet.thread_pool.queue.length"),gcPauseSeconds:maxCounter("dotnet.gc.pause.time"),
    usedConnections:maxCounter("db.client.connection.count","used"),
    serverRequestP95Seconds:maxCounter("http.server.request.duration"),
    serverByRoute:Object.fromEntries(["me","projects","metrics","publication","series"].map(route=>{
      const durations=counters.filter(c=>c.route===route && c.p95);
      return [route,{middlewareP95Ms:extrema(durations.filter(s=>s.metric==="harbor.request"),"value"),
        requestP95Sec:extrema(durations.filter(s=>s.metric==="http.server.request.duration"),"value")}];
    }))};
}

export function traceSummary(run) {
  assert.ok(run.diagnostic);
  evidenceIdentity(run.build,run.seedBuild,run.environment.tag,run.measuredTag);
  assert.equal(run.final.ledger,expectedLedger(1));
  assert.deepEqual(run.schedule,schedule({...run.schedule,fullBrowser:true,backups:true}));
  const {trace,profile,identities}=run.diagnostic;
  const conditions={};
  const keys=run.probeOutcomes.map(x=>x.key);
  assert.ok(["sentinels","baseline","extended"].includes(profile));
  assert.equal(run.schedule.shared,profile!=="baseline");
  const expected=run.schedule.modes.flatMap(off=>run.schedule.scenarios.map(([range,load])=>
    [off?"uncached":"warm",range?"threeYears":"ninetyDays",load].join("-")));
  assert.deepEqual(keys,expected.filter(key=>profile!=="sentinels"||sentinels.includes(key)));
  assert.equal(run.clients.browsers,10);
  assert.ok([1,10].includes(identities));
  for(const key of keys){
    assert.match(key,/^(warm|uncached)-(ninetyDays|threeYears)-(imports|idle|both|backup|sameProjectBoth)$/);
    const sample=run[key],requests=sample.requests;
    const gate=checkWaves(sample,run.schedule,key);
    assert.deepEqual({key,...gate},run.probeOutcomes.find(o=>o.key===key));
    const telemetry=key.startsWith("warm")?run.telemetryOn:run.telemetryOff;
    const summarize=rows=>({count:rows.length,data:p95(rows.map(x=>x.data)),plots:p95(rows.map(x=>x.elapsed)),
      start:p95(rows.map(x=>x.requests.find(r=>r[0]==="series")[1])),
      response:p95(rows.map(x=>x.requests.find(r=>r[0]==="series")[2])),
      late:rows.filter(r=>r.elapsed>(key.includes("threeYears")?5000:2000)).length,
      ...(trace?timing(rows):{})});
    const waves=sample.waves.map(w=>{
      const rows=requests.filter(r=>r.wave===w.index);
      return {...summarize(rows),validationMs:Math.round(w.checked-w.end),
        telemetry:trace?correlate(telemetry,w.start,w.end):undefined};
    });
    const components=run[key+"-components"];
    const activity=key.split("-").at(-1);
    conditions[key]={...summarize(requests),...gate,waves,hostBusyPercent:sample.hostBusyPercent,
      overlapping:activity==="idle"?null:sample.overlaps[activity==="backup"?"backupWorkers":activity],
      uploadP95:sample.uploads?.p95,missedTicks:sample.writer?.missedTicks,
      backupMs:run[key+"-backup"]?.elapsedMs,
      components:components?Object.fromEntries(["static","metadataAndSeries","series"]
        .map(k=>[k,p95(components[k].values)])):undefined};
  }
  return {diagnostic:true,trace,profile,identities,tag:run.measuredTag,manifest:run.build.manifest.sha256,
    harness:run.harness.sha256,schedule:run.schedule.seed,remote:run.clients.remote,
    browser:run.clients.browser,firstTouch:run.firstTouch,
    clockUncertaintyMs:trace?Math.max(run.clockStart.uncertainty,run.clockEnd.uncertainty):undefined,
    clockDriftMs:trace?run.clockEnd.offset-run.clockStart.offset:undefined,
    telemetryErrors:trace?[...run.telemetryOn.errors,...run.telemetryOff.errors]:undefined,conditions};
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  console.log(JSON.stringify(traceSummary(JSON.parse(readFileSync(process.argv[2],"utf8"))),null,2));
