import test from "node:test";
import assert from "node:assert/strict";
import { scale,labelIndices } from "../../client/timeline-scale.js";
import { preload,seriesPath } from "../../client/page-query.js";

test("timelines preserve sign, gaps, negative zero and fractional and large domains",()=>{
  for(const values of [[null,null],[0,-0],[-2,7],[-13,-1],[0.001,0.0012],[1e-12,9e-12],[-9e14,3e12]]){
    const {ticks,position}=scale(values,148);
    assert.ok(ticks.includes(0));
    assert.ok(ticks.every((n,i)=>Number.isFinite(n)&&(!i||n>ticks[i-1])));
    for(const n of values.filter(n=>n!==null))
      assert.ok(position(n)>=-1e-8&&position(n)<=148+1e-8);
  }
  assert.deepEqual(labelIndices(350,1,100),[0]);
  assert.deepEqual(labelIndices(100,0,100),[]);
  assert.deepEqual(labelIndices(600,91,150),[0,23,45,68,90]);
});

test("only prefetch the active publication and include the selected page, filters and batch window",async()=>{
  const id=crypto.randomUUID(),pid=crypto.randomUUID();
  const route="#"+pid+"/overview/"+id+"/chosen";
  const path="/dashboards/"+id;
  const board={revision:12,design:{pages:[{id:"start"},{id:"chosen",sections:[{widgets:Array(17)}]}]}};
  const period={from:"2026-01-01",to:"2026-02-01","filter.store":"north","filter.other":""};
  const api=async key=>key.endsWith(id)?board:[];
  const controller=new AbortController();
  const early=preload(api,route,controller.signal,period);
  await early.get(path);
  const url=seriesPath(path,"chosen",period,12,17,0);
  assert.equal(early.size,3);
  assert.ok(early.has(url));
  assert.match(url,/publication=12&filter.store=north&start=0$/);
  const missing=preload(api,route.replace("chosen","unknown"),controller.signal,period);
  await missing.get(path);
  assert.equal(missing.size,2);
  const cancelled=preload(api,route,controller.signal,period);
  controller.abort();
  await cancelled.get(path);
  assert.equal(cancelled.size,2);
  assert.equal(preload(api,route.replace("overview","design"),controller.signal).size,0);
});
