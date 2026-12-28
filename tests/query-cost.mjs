import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
import {isolated} from "../build/isolated.mjs";

await isolated(async({origin,sql,token})=>{
  sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
  const owner=await token("owner"),reader=await token("reader"),service=await token("analyst");
  async function send(path,body,revision,who=owner){
    const res=await fetch(origin+"/api/v1/projects"+path,{
      headers:{authorization:"Bearer "+who,"content-type":"application/json",
        ...(revision?{"If-Match":'"'+revision+'"'}:{})},
      method:revision?"PATCH":body?"POST":"GET",body:body?JSON.stringify(body):undefined
    });
    const data=await res.json();
    assert.ok(res.ok,path+" "+JSON.stringify(data));
    return data;
  }
  const projects=await send("");
  const store=projects.find(p=>p.name==="Online Store");
  const path="/"+store.id;
  const [ds]=await send(path+"/datasets");
  const calc={key:"volume",name:"Order count",description:"Synthetic activity",owner:"editor",
    datasetId:ds.id,valueField:"count",aggregation:"sum",unit:"orders",precision:0,dimensions:["store","region"]};
  const metric=path+"/metrics/volume";
  const values=metric+"/values?from=2028-02-29&to=2028-03-01";
  const grant=subject=>send(path+"/integrations",{subject,datasets:[ds.id],profile:"viewer",
    expires:new Date(Date.now()+3600000).toISOString()});
  await grant("analyst");
  const time=async action=>{
    const a=performance.now();
    await action();
    return Math.round((performance.now()-a)*100)/100;
  };
  const measure=async action=>{
    await action();
    const samples=[];
    for(let i=0;i<30;i++)samples.push(await time(action));
    samples.sort((a,b)=>a-b);
    return {p50:samples[14],p95:samples[28]};
  };
  const profile=async latest=>{
    const query=async(who,version)=>{
      const result=await send(values,null,null,who);
      assert.equal(result.version,version);
      assert.equal(result.points[0].value,25);
    };
    return {
      editor:await measure(()=>query(owner,latest)),
      service:await measure(()=>query(service,1)),
      pinned:await measure(async()=>assert.equal((await send(metric+"?version=1")).version,1))
    };
  };
  console.log("Initial catalog",await profile(1));
  for(let i=1;i<=120;i++)await send(metric,calc,i);
  const grants=[];
  for(let i=0;i<50;i++){
    const {id,revision}=await grant("reader-"+i);
    grants.push({id,revision});
  }
  await send(path+"/workspace/revoke-selected/"+randomUUID(),{grants});
  console.log("121 versions and 50 revoked grants",await profile(121));
  assert.equal((await send(metric,null,null,reader)).version,1);
  assert.equal((await send(metric)).version,121);
  const rows=Array.from({length:1000},(_,i)=>({observedAt:new Date(Date.UTC(2029,0,1,0,i)).toISOString(),
    store:"north",region:"Coast",count:i,revenue:5}));
  const importPath=path+"/datasets/"+ds.id+"/imports";
  const validate=()=>send(importPath+"/validate",{batchId:randomUUID(),schemaVersion:1,rows});
  const write=()=>send(importPath,{batchId:randomUUID(),schemaVersion:1,rows:rows.slice(0,1)});
  const serial=await measure(write);
  const overlap=await measure(()=>Promise.all([validate(),validate(),write()]));
  console.log("One write, then concurrent validations and write",serial,overlap);
  assert.equal((await send(metric+"/values?from=2029-01-01&to=2029-01-02")).points[0].value,0);
});
