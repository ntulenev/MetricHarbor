import {daily} from "./daily.mjs";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {invoke} from "./invoke.mjs";

export async function migrateSource({id,send,origin,token,sql,backup,restart}){
  async function api(path,body) {
    const response=await fetch(origin+"/api/v1/projects/"+id+path,{
      headers:{connection:'close',authorization:"Bearer "+await token("owner"),"content-type":"application/json"},
      method:body?"POST":"GET",body:JSON.stringify(body)
    });
    const data=await response.json();
    assert.ok(response.ok,path+" "+JSON.stringify(data).slice(0,200));
    return data;
  }
  const [source]=await api("/datasets");
  const target=await api("/datasets",{key:"new_orders",name:"Sales by channel",grain:"instant",timeZone:"UTC",
    fields:[...source.fields.map(({key,name,type,required,keyPart})=>({key,name,type,required,keyPart})),
      {key:"channel",name:"Channel",type:"text",required:true,keyPart:true}]});
  const base={target:target.id,schema:target.version};
  const sourceRows=await api("/datasets/"+source.id+"/rows?limit=200");
  const rows=sourceRows.map(({observedAt,values},i)=>({
    observedAt,channel:i%2?"A":"B",store:values.store.text,region:values.region.text,
    count:Number(values.count.text),revenue:Number(values.revenue.text)}));
  const packet={...base,rows};
  const before=sql("select count(*) from import_batches");
  await send("inspect",{...packet,rows:[rows[0],rows[0]]},409);
  const invalid=await send("inspect",{...packet,collect:true,
    rows:Array.from({length:1000},()=>({...rows[0],channel:null}))});
  assert.deepEqual(invalid.errors.map(e=>e.row),Array.from({length:1000},(_,i)=>i+1));
  assert.ok(invalid.errors.every(e=>e.field==="channel"&&e.code==="required_field"));
  const preview=await send("inspect",packet);
  const impact=await send("migration-panel?dataset="+source.id);
  assert.equal(impact.sourceRows,42);
  assert.ok(impact.impact.some(w=>w.page==="Overview"&&w.widget==="Daily orders"&&w.published));
  assert.equal(preview.inserted,42);
  assert.equal(sql("select count(*) from import_batches"),before);
  const chunks=await Promise.all([rows.slice(0,2),rows.slice(2)].map(async part=>
    (await send("inspect",{...base,rows:part})).chunk));
  const start={...base,source:source.id,backup,count:rows.length,stamp:preview.stamp,chunks};
  await send("begin-migration",{...start,chunks:[]},400);
  await send("begin-migration",{...start,backup:randomUUID()},409);
  const other=await api("/datasets",{key:"unbalanced",name:"Incorrect allocation",grain:"instant",timeZone:"UTC",
    fields:target.fields.map(({key,name,type,required,keyPart})=>({key,name,type,required,keyPart}))});
  const shifted=rows.map((row,i)=>({...row,count:row.count+(i===0?1:i===1?-1:0)}));
  const bad={target:other.id,schema:other.version,rows:shifted};
  const dry=await send("inspect",bad);
  const {id:refused}=await send("begin-migration",{...start,target:other.id,stamp:dry.stamp,chunks:[dry.chunk]});
  await send("stage",{...bad,job:refused});
  await send("apply-file",{job:refused});
  const difference=await send("compare",{job:refused});
  assert.equal(difference.source.totals.count,difference.target.totals.count);
  assert.equal(difference.differences,4);
  await send("cutover",{job:refused,reason:"Balanced totals only"},409);
  sql("update datasets set last_changed_at=now() where id='"+other.id+"'");
  await send("compare",{job:refused},412);
  await send("abandon",{job:refused});
  const manifest={...start,file:randomUUID()};
  const {id:job}=await send("begin-migration",manifest);
  assert.equal((await send("begin-migration",manifest)).id,job);
  assert.ok(!(await send("migration-panel")).jobs.some(j=>j.options.chunks));
  await send("takeover",{job},412);
  sql("update project_jobs set owner_id=(select id from users where subject='reader' limit 1) where id='"+job+"'");
  await send("takeover",{job},403,"reader");
  assert.ok((await send("migration-panel")).jobs.find(j=>j.id===job).takeover);
  await send("takeover",{job});
  assert.equal(sql("select count(*) from audit_entries where action='takeover' and resource='"+job+"'"),"1");
  await send("stage",{...packet,job,rows:rows.slice(2)},409);
  const key=randomUUID();
  await send("stage",{...packet,job,rows:rows.slice(0,2)},200,"owner",key);
  await send("pause-upload",{job});
  await send("stage",{...packet,job},412);
  await restart();
  await send("resume-upload",{job});
  assert.equal((await send("stage",{...packet,job,rows:rows.slice(0,2)},200,"owner",key)).loaded,2);
  await send("stage",{...packet,job,rows:[{...rows[2],channel:null}]},422);
  assert.equal(sql("select count(*) from observations where dataset_id='"+target.id+"'"),"0");
  await send("stage",{...packet,job,rows:rows.slice(2)});
  const applyKey=randomUUID();
  const receipt=await send("apply-file",{job},200,"owner",applyKey);
  assert.deepEqual(await send("apply-file",{job},200,"owner",applyKey),receipt);
  assert.equal(sql("select count(*) from staged_observations where job_id='"+job+"'"),"0");
  const compare=await send("compare",{job});
  assert.equal(compare.source.rows,42);
  assert.equal(compare.target.rows,42);
  assert.equal(+compare.target.totals.count,335);
  assert.equal(compare.differences,0);
  const ref={from:"2028-02-29",to:"2028-03-01"};
  const read=async n=>{
    const value=await api("/metrics/volume/values?"+new URLSearchParams(ref));
    assert.equal(+value.points[0].exactValue,n);
    const mcp=await invoke(origin,token,"owner","client","query_metric",{projectId:id,metricKey:"volume",...ref});
    assert.equal(+mcp.points[0].exactValue,n);
  };
  await read(25);
  await send("cutover",{job,reason:" "},409);
  await send("cutover",{job,reason:"x".repeat(241)},409);
  const reason="Checked expected variance and paused writer";
  const request=randomUUID();
  await send("cutover",{job,reason},200,"owner",request);
  await send("cutover",{job,reason},200,"owner",request);
  assert.equal(sql("select max(version) from metrics where project_id='"+id+"'"),"2");
  await read(25);
  assert.equal(+(await api("/metrics/volume/values?from=2028-02-16&to=2028-03-01")).points[0].exactValue,335);
  await send("rollback",{job,reason:""},409);
  await send("rollback",{job,reason});
  await read(25);
  assert.equal(sql("select max(version) from metrics where project_id='"+id+"'"),"3");
  assert.equal(sql("select max(version) from metrics where project_id<>'"+id+"'"),"1");
  console.log("Validated import, staging, restart, comparison, cutover, replay and reversal passed");
  await daily({send,sql,read,id,source});
}
