import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdirSync,mkdtempSync,writeFileSync,rmSync} from "node:fs";
import {join} from "node:path";
import {blocks,checkedAssets} from "../../build/compare-capacity.mjs";
import {publishManifest} from "../../build/publish-manifest.mjs";
import {linkRequests} from "../../build/navigation-trace.mjs";
import {parseCounters} from "../../build/capacity-telemetry.mjs";
import {correlate} from "../../build/trace-summary.mjs";

function openTrace(){
  const calls=["version","me","projects","metrics","publication","series"].map((route,i)=>({
    route,status:200,trace:String(i).repeat(32),call:i===5?305:5,start:i===5?306:6,
    headers:i===5?351:10,firstByte:i===5?350:10,end:i===5?500:100,decode:i===5?352:11,decoded:i===5?504:300,
    server:{app:40,sql:8,pool:1,locks:2,db:35}
  }));
  return {calls,events:[],tasks:[],document:{end:2},gaps:[[100,290]],data:528,plots:650};
}

test("trace separates response consumption, continuation, dispatch and drawing without exporting trace IDs",()=>{
  const keys=[];
  const trace=linkRequests(openTrace(),keys);
  assert.equal(keys.length,6);
  assert.equal(keys[trace.calls[2].request-1],"2".repeat(32));
  assert.ok(!JSON.stringify(trace).includes("2".repeat(32)));
  assert.deepEqual(trace.phases,{document:2,firstFetch:5,publication:100,continuation:200,dispatch:5,queued:1,
    seriesStart:306,seriesDuration:194,afterResponse:28,render:122,data:528,plots:650,longestGap:190});
});

test("incomplete requests, invalid markers, failures and missing timers are refused",()=>{
  for(const change of [s=>s.calls.pop(),s=>s.calls.push(s.calls[2]),s=>s.calls[1].status=401,
    s=>delete s.calls[1].server.db,s=>s.data=400,s=>s.plots=527,s=>delete s.calls[2].trace,
    s=>s.calls[2].trace="synthetic text",s=>s.calls[5].start=10]){
    const trace=openTrace();
    change(trace);
    assert.throws(()=>linkRequests(trace,[]));
  }
});

test("counter export retains selected bounded fields and omits pool names and routes",()=>{
  const prefix="2026-02-01T10:00:00Z,";
  const data=parseCounters(["header",
    prefix+"Npgsql,db.client.connection.count ({connection})[db.client.connection.pool.name=synthetic-secret;db.client.connection.state=used],Metric,8",
    prefix+"System.Runtime,dotnet.thread_pool.queue.length ({work_item}),Metric,25",
    prefix+"MetricHarbor,harbor.request (ms)[route=/private/dashboards/{id:guid};Percentile=95],Metric,3.8",
    prefix+"MetricHarbor,harbor.request (ms)[route=/private/dashboards/{id:guid};Percentile=50],Metric,3.5",
    prefix+"Unknown,unrelated name,Metric,42"].join("\n"),Date.parse("2026-02-01T09:59:59Z"));
  assert.equal(data.length,3);
  assert.equal(data[0].tag,"used");
  assert.ok(!JSON.stringify(data).match(/private|synthetic-secret/));
  const telemetry={rows:[{at:1001,source:"postgres",values:{blocked:2}},{at:999,source:"postgres",values:{blocked:0}}],
    host:[],runtime:data};
  const wave=correlate(telemetry,999,1000);
  assert.equal(wave.blocked,0);
  assert.equal(wave.usedConnections,8);
  assert.equal(wave.serverByRoute.publication.middlewareP95Ms,3.8);
  assert.equal(wave.runtimeQueue,25);
  assert.equal(wave.peakBusy,null);
  assert.equal(correlate(telemetry,1002,2000).blocked,null);
});

test("work histograms retain only bounded workload names and interval p95",()=>{
  const header="12/31/2026 10:00:00,MetricHarbor,harbor.work.";
  const data=parseCounters(["header",
    header+"project (ms)[workload=review;Percentile=95],Metric,6",
    header+"transaction (ms)[workload=general;Percentile=95],Metric,15",
    header+"lag (ms)[workload=alert;Percentile=95],Metric,22",
    header+"render (ms)[workload=report;Percentile=95],Metric,9",
    header+"pool (ms)[workload=general;Percentile=50],Metric,4",
    header+"pool (ms)[workload=reviewer;Percentile=95],Metric,3",
    header+"other (ms)[workload=alert;Percentile=95],Metric,1"].join("\n"),0);
  assert.deepEqual(data.map(s=>[s.workload,s.value]),[["review",6],["general",15],["alert",22],["report",9]]);
  assert.ok(data.every(s=>s.p95&&Number.isFinite(s.at)));
});

test("both candidate orders occur in each tracing profile",()=>{
  const order=blocks();
  assert.deepEqual(order.map(x=>x.rc),[4,5,5,4,5,4,4,5]);
  for(let n=0;n<order.length;n+=2){
    assert.equal(order[n].trace,order[n+1].trace);
    assert.equal(order[n].seed,order[n+1].seed);
  }
  for(const trace of [false,true]){
    const pairs=order.filter(x=>x.trace===trace);
    assert.equal(pairs[0].rc,pairs[3].rc);
    assert.notEqual(pairs[0].rc,pairs[2].rc);
  }
});

test("a diagnostic can never be promoted via the release summarizer",()=>{
  const base="src/Host.Tests/bin/TestRuns";
  mkdirSync(base,{recursive:true});
  const dir=mkdtempSync(join(base,"trace-test-"));
  try{
    const path=join(dir,"trial.json");
    writeFileSync(path,JSON.stringify({diagnostic:{profile:"extended"}}));
    const result=spawnSync(process.execPath,["build/reference-summary.mjs",path],{encoding:"utf8",windowsHide:true});
    assert.notEqual(result.status,0);
    assert.match(result.stderr,/Diagnostic trials cannot qualify/);
    const root=join(dir,"reference"), staged=join(dir,"staged");
    for(const child of [root,staged])mkdirSync(join(child,"wwwroot"),{recursive:true});
    for(const name of ["app.js","app.css","chart-engine.js","index.html"])
      writeFileSync(join(root,"wwwroot",name),"synthetic");
    const manifest=publishManifest(root);
    assert.equal(checkedAssets(staged,{root,manifest}),manifest.sha256);
    writeFileSync(join(root,"wwwroot","app.js"),"modified");
    assert.throws(()=>checkedAssets(staged,{root,manifest}));
  }finally{rmSync(dir,{recursive:true,force:true});}
});
