import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {archivedRuns,auditArchive,checkWaves,p95,pacedWriter,schedule,writerStats} from "../../build/capacity-controls.mjs";
import {remoteOrigins} from "../../build/capacity-host.mjs";
import {intersections} from "../../build/reference-values.mjs";

const plan={attempts:3,repetitions:3,fullBrowser:true,shared:true,backups:true,seed:"reference"};

test("one writer retains its clock, skips missed ticks and stops without a late upload",async()=>{
  let now=0,active=false;
  const updates=[];
  await pacedWriter(()=>now,async delay=>{now+=delay+20;},()=>now>=4900,async(start,slot)=>{
    assert.equal(active,false);
    active=true;
    await Promise.resolve();
    now+=slot===1?2600:100;
    active=false;
    updates.push({start,slot,end:now});
  });
  assert.deepEqual(updates.map(x=>[x.start,x.slot]),[[0,0],[1020,1],[3620,3],[4020,4]]);
  assert.equal(writerStats(updates,4900).missedTicks,1);
});
test("the published 108 decisions and 9,720 opens still reconcile",()=>{
  const results=archivedRuns().flatMap(run=>run.conditions);
  assert.equal(results.length,108);
  assert.equal(results.filter(x=>x.outcome==="fail").length,28);
  assert.equal(results.filter(x=>x.outcome==="pass").length,80);
});

test("incomplete or inconsistent archives cannot qualify",()=>{
  const original=JSON.parse(readFileSync("docs/capacity-2.3.0-rc.5.json","utf8"));
  for (const mutate of [
    (r,c)=>c.raw.pop(),(r,c)=>c.errors++,(r,c)=>c.raw[0][0]=null,
    (r,c)=>c.pageMs.p95++,(r,c)=>c.waveP95Ms[1]++,
    r=>r.seedBuild.manifest.sha256="different",r=>delete r.sharedConditions
  ]) {
    const run=structuredClone(original);
    mutate(run,run.conditions["uncached-ninetyDays-idle"]);
    assert.throws(()=>auditArchive(run));
  }
});

test("seeded order is repeatable and shared work only extends a mode",()=>{
  const first=schedule(plan);
  assert.deepEqual(first,schedule(plan));
  assert.deepEqual(first.scenarios.slice(0,8),schedule({...plan,shared:false}).scenarios);
  assert.notDeepEqual(first.scenarios,schedule({...plan,seed:"another"}).scenarios);
  assert.throws(()=>schedule({...plan,backups:false}));
  assert.throws(()=>schedule({...plan,attempts:0}));
  assert.throws(()=>schedule({...plan,seed:"../bad"}));
});

function fixture(){
  const waves=Array.from({length:9},(_,index)=>({index,start:5000*index,end:5000*index+4000,
    checked:5000*index+4100,plotP95:1000}));
  const requests=waves.flatMap(wave=>Array.from({length:10},(_,slot)=>({
    slot,project:slot,board:0,wave:wave.index,start:wave.start,end:wave.start+1000,
    elapsed:1000,data:800,requests:[["series",200,600]]
  })));
  const activity={imports:[],backupWorkers:[]};
  return {waves,activity,requests,errors:0,overlaps:intersections(requests,[],[])};
}

test("a delayed trial survives aggregation, partial and corrupted waves fail closed",()=>{
  const verify=s=>checkWaves(s,plan,"uncached-ninetyDays-idle");
  const sample=fixture();
  assert.equal(verify(sample).outcome,"pass");
  for(const entry of sample.requests.slice(30,60)){
    entry.elapsed+=2000;
    entry.end+=2000;
    sample.waves[entry.wave].plotP95=3000;
  }
  assert.equal(verify(sample).outcome,"fail");
  assert.equal(p95(sample.requests.map(r=>r.elapsed)),3000);
  for(const change of [s=>s.waves.pop(),s=>s.requests.pop(),s=>s.requests[1].slot=0,
    s=>s.requests[0].data=500,s=>s.requests[0].data=NaN,s=>s.requests[0].project=1,
    s=>s.requests[0].wave=1,s=>s.errors++,s=>s.waves[0].end=5001,
    s=>s.overlaps.both++,s=>s.requests[0].requests=[]]){
    const s=fixture();
    change(s);
    assert.throws(()=>verify(s));
  }
  assert.equal(checkWaves(fixture(),plan,"uncached-ninetyDays-both").outcome,"inconclusive");
});

test("writer reports deferred ticks and distinguishes a trailing completion",()=>{
  const writer=writerStats([{start:100,end:2700},{start:2700,end:3200}],3000);
  assert.equal(writer.missedTicks,1);
  assert.equal(writer.completedBeforeStop,1);
  assert.equal(writer.rows,40);
  assert.equal(writerStats([],100),null);
});

test("separate browser profile requires two distinct forwarded loopback origins",()=>{
  const portal="http://127.0.0.1:5601", issuer="http://127.0.0.1:5602";
  const config={HARBOR_BROWSER_ENDPOINT:"ws://127.0.0.1:5438",HARBOR_BROWSER_ORIGIN:portal,
    HARBOR_BROWSER_ISSUER:issuer};
  assert.deepEqual(remoteOrigins({}),{});
  assert.deepEqual(remoteOrigins(config),{portal,issuer});
  for(const address of [portal,undefined,"http://example.test:5602","http://127.0.0.1:65536"])
    assert.throws(()=>remoteOrigins({...config,HARBOR_BROWSER_ISSUER:address}));
});
