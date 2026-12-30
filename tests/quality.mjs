import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
import {isolated} from "../build/isolated.mjs";

await isolated(async ({origin,token,sql,restart})=>{
  sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
  const owner=await token("owner"),reader=await token("reader"),editor=await token("editor");
  async function send(path,method="GET",body,status=200,revision,who=owner){
    const response=await fetch(origin+"/api/v1/projects"+path,{method,headers:{
      authorization:"Bearer "+who,"content-type":"application/json",
      ...(revision?{"if-match":String(revision)}:{})
    },body:JSON.stringify(body)});
    const result=await response.json();
    assert.equal(response.status,status,method+" "+path+" "+response.status+" "+result.code);
    return result;
  }
  const projects=await send("");
  const project=projects.find(p=>p.slug==="online-store");
  const base="/"+project.id,quality=base+"/quality";
  const dataset=await send(base+"/datasets","POST",{key:"deliveries",name:"Daily checks",grain:"instant",
    timeZone:"UTC",fields:[{key:"service",name:"Service",type:"text",required:true,keyPart:true},
    {key:"quantity",name:"Quantity",type:"number",required:true,keyPart:false}]},201);
  const target=base+"/datasets/"+dataset.id;
  const path=quality+"/rules/"+dataset.id;
  const rule={period:"daily",graceHours:2,minimumRows:2,groupField:"service",groups:["East","West"]};
  const configure=(body,status=200,revision=1,who)=>send(path,"PUT",body,status,revision,who);
  await send(quality+"/rules","GET",undefined,403,null,reader);
  await configure(rule,403,1,reader);
  await configure({...rule,groups:["East","East"]},400);
  await configure({...rule,groupField:"quantity"},422);
  await send(path,"PUT",rule,428);
  const saved=await configure(rule);
  assert.equal(saved.latest.status,"missing_delivery");
  assert.equal(saved.revision,2);
  assert.deepEqual((await send(quality+"/rules"))[0],saved);
  await configure(rule,412);
  const day=Date.parse(saved.latest.window.from);
  const observation=(service,offset=0)=>({service,quantity:4,observedAt:new Date(day+offset*86400000+3600000).toISOString()});
  const batch=(...rows)=>({batchId:randomUUID(),schemaVersion:1,mode:"upsert",rows});
  const deliver=body=>send(target+"/imports","POST",body);
  await deliver(batch(observation("East",-1)));
  const old=await configure(rule,200,2);
  assert.equal(old.latest.status,"old_observations");
  const partial=batch(observation("East"));
  await deliver(partial);
  const checked=await configure(rule,200,3);
  assert.equal(checked.latest.status,"missing_groups");
  assert.deepEqual(checked.latest.missing,["West"]);
  assert.equal(checked.latest.batch,partial.batchId);
  console.log("Calendar rules, coverage, revisions and authorization passed");
});
