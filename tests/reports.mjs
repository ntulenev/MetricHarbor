import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
import {isolated} from "../build/isolated.mjs";

await isolated(async ({origin,token,sql,restart})=>{
  sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
  const owner=await token("owner"),reader=await token("reader"),editor=await token("editor");
  async function send(path,method="GET",body,status=200,who=owner,revision){
    const response=await fetch(origin+"/api/v1/projects"+path,{method,headers:{
      authorization:"Bearer "+who,"content-type":"application/json",
      ...(revision?{"if-match":'"'+revision+'"'}:{})
    },body:JSON.stringify(body)});
    const result=await response.json();
    assert.equal(response.status,status,method+" "+path+" "+response.status+" "+result.code);
    return result;
  }
  const projects=await send("");
  const project=projects.find(p=>p.slug==="online-store"),base="/"+project.id;
  sql("update memberships set role='editor' where project_id='"+project.id+
      "' and user_id=(select id from users where subject='editor')");
  const source=await send(base+"/datasets","POST",{key:"counters",name:"Daily counters",grain:"instant",
    timeZone:"UTC",fields:[{key:"zone",name:"Area",type:"text",required:true,keyPart:true},
    {key:"amount",name:"Amount",type:"number",required:true,keyPart:false}]},201);
  const record=amount=>send(base+"/datasets/"+source.id+"/imports","POST",{batchId:randomUUID(),
    schemaVersion:1,mode:"upsert",rows:[{observedAt:"2028-02-29T11:00:00Z",zone:"Central",amount:12},
      {observedAt:"2028-02-29T14:00:00Z",zone:"Central",amount},
      {observedAt:"2028-02-29T12:00:00Z",zone:"East",amount:5}]});
  await record(8);
  const metric=await send(base+"/metrics","POST",{key:"signals",name:"Signals",owner:"Editor",description:"",
    datasetId:source.id,valueField:"amount",dimensions:["zone"],precision:2,unit:"items",aggregation:"sum"},201);
  const board=await send(base+"/dashboards","POST",{name:"Monitoring"},201);
  const dashboard=base+"/dashboards/"+board.id;
  const widget={id:randomUUID(),type:"kpi",interval:"total",metricId:metric.id,metricVersion:1,
    title:"Signal total",layout:{x:0,y:0,width:4,height:4},filterField:source.fields[0].id};
  const page={id:randomUUID(),name:"Status",sections:[{id:randomUUID(),name:"Summary",widgets:[widget]}]};
  const design={name:"Monitoring",pages:[page],from:"2028-02-29",to:"2028-03-01"};
  await send(dashboard+"/draft","PUT",design,200,owner,1);
  const publish=()=>dashboard+"/publish?audienceRevision="+project.revision;
  await send(publish(),"POST",{},200,owner,2);
  const root=base+"/editions",path=root+"/"+randomUUID();
  const scope="?dashboard="+board.id+"&page="+page.id;
  const range=scope+"&publication=3&from=2028-02-29&to=2028-03-01";
  const selected=range+"&filter."+widget.filterField+"=Central";
  await send(path+selected,"POST",{},403,reader);
  await send(path+range+"&filter."+randomUUID()+"=East","POST",{},422);
  await send(path+range.replace("publication=3","publication=2"),"POST",{},412);
  const draft=await send(path+selected,"POST",{},200,editor);
  assert.equal(draft.status,"draft");
  assert.equal(draft.incomplete,false);
  const exact=edition=>edition.readings[0].data.points[0].exactValue;
  assert.equal(exact(draft),"20");
  assert.equal(draft.readings[0].data.sourceToken,null);
  assert.equal(draft.readings[0].data.filters.zone,"Central");
  assert.deepEqual(await send(root+scope,"GET",undefined,200,reader),[]);
  await send(path,"GET",undefined,404,reader);
  await send(path+"?live=true","GET",undefined,404,reader);
  await record(10);
  await restart(false);
  assert.equal(exact(await send(path)),"20");
  assert.equal(exact(await send(path+selected,"POST",{})),"20");
  assert.equal((await send(root+scope)).length,1);
  await send(path+range,"POST",{},409);
  assert.equal(exact(await send(path+"?live=true")),"22");
  await send(path+"/publish","POST",{},428);
  await send(path+"/publish","POST",{},403,reader,draft.revision);
  const approved=await send(path+"/publish","POST",{},200,editor,draft.revision);
  await send(path+"/publish","POST",{},412,editor,draft.revision);
  assert.equal(approved.status,"published");
  assert.equal(exact(await send(path,"GET",undefined,200,reader)),"20");
  assert.equal(exact(await send(path+"?live=true","GET",undefined,200,reader)),"22");
  assert.equal((await send(root+scope,"GET",undefined,200,reader)).length,1);
  const empty=root+"/"+randomUUID();
  const missing=await send(empty+selected.replace("Central","West"),"POST",{});
  assert.equal(missing.incomplete,true);
  await send(empty+"/publish","POST",{reason:"  "},400,editor,missing.revision);
  const accepted=await send(empty+"/publish","POST",{reason:"Late delivery"},200,editor,missing.revision);
  assert.equal(accepted.reason,"Late delivery");
  assert.equal(accepted.incomplete,true);
  console.log("Report approval, stale revisions and incomplete captures passed");
  console.log("Published page capture, exact values, restart, replay, corrections and draft privacy passed");
});
