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
  const rows=[["north","A",12],["north","B",8],["south","B",5]].map(([store,channel,count])=>({
    observedAt:"2028-02-29T08:00:00Z",store,channel,count,revenue:-1.25,region:"Area"}));
  const packet={...base,rows};
  const before=sql("select count(*) from import_batches");
  await send("inspect",{...packet,rows:[rows[0],rows[0]]},409);
  const preview=await send("inspect",packet);
  assert.equal(preview.inserted,3);
  assert.equal(sql("select count(*) from import_batches"),before);
  const start={...base,source:source.id,backup,count:3,stamp:preview.stamp};
  await send("begin-migration",{...start,backup:randomUUID()},409);
  const {id:job}=await send("begin-migration",start);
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
  await send("apply-file",{job});
  const compare=await send("compare",{job});
  assert.equal(compare.source.rows,42);
  assert.equal(compare.target.rows,3);
  assert.equal(+compare.target.totals.count,25);
  const ref={from:"2028-02-29",to:"2028-03-01"};
  const read=async n=>{
    const value=await api("/metrics/volume/values?"+new URLSearchParams(ref));
    assert.equal(+value.points[0].exactValue,n);
    const mcp=await invoke(origin,token,"owner","client","query_metric",{projectId:id,metricKey:"volume",...ref});
    assert.equal(+mcp.points[0].exactValue,n);
  };
  await read(25);
  const reason="Checked expected variance and paused writer";
  const request=randomUUID();
  await send("cutover",{job,reason},200,"owner",request);
  await send("cutover",{job,reason},200,"owner",request);
  assert.equal(sql("select max(version) from metrics where project_id='"+id+"'"),"2");
  await read(25);
  await send("rollback",{job,reason});
  await read(25);
  assert.equal(sql("select max(version) from metrics where project_id='"+id+"'"),"3");
  assert.equal(sql("select max(version) from metrics where project_id<>'"+id+"'"),"1");
  console.log("Validated import, staging, restart, comparison, cutover, replay and reversal passed");
  await daily({send,sql,read,id,source});
}
