import test from "node:test";
import assert from "node:assert/strict";
import { scale,labelIndices } from "../../client/timeline-scale.js";
import { preload,seriesPath,readWindow,readPage } from "../../client/page-query.js";

test("whole counts have integral ticks while fractional measurements retain detail",()=>{
  assert.deepEqual(scale([0,1,2],220,true).ticks,[0,1,2]);
  assert.deepEqual(scale([-1,1],220,true).ticks,[-1,0,1]);
  assert.ok(scale([0,14],220,true).ticks.every(Number.isInteger));
  assert.ok(scale([0,1.5],220).ticks.some(n=>!Number.isInteger(n)));
});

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
  board.design.pages[1].sections[0].widgets=Array.from({length:16},(_,i)=>
    i===15?{type:"dualAxis",rightAxis:{id:"second"}}:{type:"kpi"});
  const paired=preload(api,route,controller.signal,period);
  await paired.get(path);
  assert.ok(paired.has(url));
  const missing=preload(api,route.replace("chosen","unknown"),controller.signal,period);
  await missing.get(path);
  assert.equal(missing.size,2);
  const cancelled=preload(api,route,controller.signal,period);
  controller.abort();
  await cancelled.get(path);
  assert.equal(cancelled.size,2);
  assert.equal(preload(api,route.replace("overview","design"),controller.signal).size,0);
});

test("a size rejection splits the original page into bounded reads and detects changed data",async()=>{
  const widgets=Array.from({length:8},(_,id)=>({id}));
  const calls=[];
  let changed=false;
  const request=async(start,count)=>{
    calls.push([start,count]);
    if(!count)throw {status:422,code:"too_many_points"};
    return Object.fromEntries(widgets.slice(start,start+count).map(w=>
      [w.id,{lastChangedAt:changed&&start?"later":"now",points:[w.id]}]));
  };
  const signal=new AbortController().signal;
  const data=await readWindow(widgets,0,request,()=>"source",signal);
  assert.deepEqual(calls,[[0,undefined],[0,4],[4,4]]);
  assert.deepEqual(widgets.map(w=>data[w.id].points[0]),widgets.map(w=>w.id));
  changed=true;
  assert.match((await readWindow(widgets,0,request,()=>"source",signal)).failure.message,/changed/);
  const path=seriesPath("/dashboards/id","page",{from:"a",to:"b"},4,17,16,1,true);
  assert.equal(path,"/dashboards/id/pages/page/preview?from=a&to=b&start=16&count=1");
});

test("invalid queries do not fan out and a superseded page cancels its early read",async()=>{
  let calls=0;
  const signal=new AbortController().signal;
  const failure={status:422,code:"invalid_dimension"};
  const result=await readWindow([{id:1},{id:2}],0,async()=>{calls++;throw failure;},()=>"source",signal);
  assert.equal(calls,1);
  assert.equal(result[1].failure,failure);
  const route="#"+crypto.randomUUID()+"/overview/"+crypto.randomUUID();
  let pending;
  const api=async(path,_method,_body,_revision,signal)=>{
    if(path.includes("/series?"))pending=signal;
    return {revision:1,design:{pages:[{id:"page",sections:[{widgets:[{}]}]}]}};
  };
  const early=preload(api,route,signal);
  await Promise.resolve();
  [...early.values()].at(-1).cancel();
  assert.equal(pending.aborted,true);
  assert.equal(signal.aborted,false);
});

test("initial and split windows share one dataset generation, retry once and never mix",async()=>{
  for(const length of [16,17,33]){
    const widgets=Array.from({length},(_,id)=>({id}));
    const calls=[];
    let changing=false;
    const controller=new AbortController();
    const request=async(start,count)=>{
      calls.push(start);
      const pass=calls.filter(x=>x===0).length;
      return Object.fromEntries(widgets.slice(start,start+(count??16)).map(w=>
        [w.id,{generation:start||pass>1&&!changing?"b":"a",lastChangedAt:"same"}]));
    };
    const read=()=>readPage(widgets,request,()=>"source",controller.signal);
    const ok=await read();
    expectSingle(ok);
    function expectSingle(page){
      assert.equal(new Set(Object.values(page).map(w=>w.generation)).size,1);
      assert.equal(Object.keys(page).length,length);
    }
    assert.equal(calls.length,length===16?1:2*Math.ceil(length/16));
    if(length===16)continue;
    changing=true;
    calls.length=0;
    assert.match((await read()).failure.message,/changed/);
    assert.equal(calls.length,2*Math.ceil(length/16));
    const distinct=await readPage(widgets,request,w=>w.id<16?"a":"b",controller.signal);
    assert.equal(Object.keys(distinct).length,length);
    controller.abort();
    assert.deepEqual(await read(),{});
  }
});

test("a superseded page ignores late 33-widget results and never splits a stale publication",async()=>{
  const widgets=Array.from({length:33},(_,id)=>({id}));
  const controller=new AbortController();
  const late=Promise.withResolvers();
  const starts=[];
  const pending=readPage(widgets,async start=>{
    starts.push(start);
    if(start===0)await late.promise;
    return {[start]:{generation:"old"}};
  },()=>"x",controller.signal);
  controller.abort();
  late.resolve();
  assert.deepEqual(await pending,{});
  assert.deepEqual(starts,[0,16,32]);
  const stale={status:412,code:"stale_revision"};
  const calls=[];
  const result=await readPage(widgets,async (start,count)=>{
    calls.push([start,count]);
    if(start===16)throw stale;
    return {[start]:{generation:"new"}};
  },()=>"x",new AbortController().signal);
  assert.equal(result.failure,stale);
  assert.deepEqual(calls,[[0,undefined],[16,undefined],[32,undefined]]);
});

test("incompatible grain is isolated, global failures end the page and splits are bounded",async()=>{
  const widgets=Array.from({length:16},(_,id)=>({id}));
  const signal=new AbortController().signal;
  let calls=0;
  const result=await readPage(widgets,async(start,count)=>{
    calls++;
    if(start===0)throw {status:422,code:"incompatible_grain"};
    return Object.fromEntries(widgets.slice(start,start+count).map(w=>[w.id,{points:[42]}]));
  },()=>"x",signal);
  assert.equal(calls,9);
  assert.equal(result[0].failure.code,"incompatible_grain");
  assert.deepEqual(result[1].points,[42]);
  const failure={status:403};
  const page=await readPage([...widgets,{id:16}],async(start)=>{
    if(start)throw failure;
    return result;
  },()=>"x",signal);
  assert.equal(page.failure,failure);
});
