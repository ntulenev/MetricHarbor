import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";

export async function alerts({send,base,reader,editor,user,foreign,restart}){
  const source=await send(base+"/datasets","POST",{key:"counters",name:"Daily counters",grain:"instant",
    timeZone:"UTC",fields:[{key:"zone",name:"Area",type:"text",required:true,keyPart:true},
    {key:"amount",name:"Amount",type:"number",required:false,keyPart:false}]},201);
  const yesterday=new Date();
  yesterday.setUTCDate(yesterday.getUTCDate()-1);
  yesterday.setUTCHours(12,0,0,0);
  const record=amount=>send(base+"/datasets/"+source.id+"/imports","POST",{batchId:randomUUID(),
    schemaVersion:1,mode:"upsert",rows:[{observedAt:yesterday.toISOString(),zone:"Central",amount}]});
  await record(12);
  const metric=await send(base+"/metrics","POST",{key:"signals",name:"Signals",owner:"Editor",description:"",
    datasetId:source.id,valueField:"amount",dimensions:["zone"],precision:2,unit:"items",aggregation:"sum"},201);
  const root=base+"/alerts",path=root+"/signals/1";
  const rule={kind:"above",threshold:10,enabled:true,severity:"critical",windowDays:1,consecutive:1,recovery:1};
  const scan=async()=>(await send(root+"/check","POST",{})).find(x=>x.key==="signals");
  for(const who of [reader,editor])await send(path+"/rule","PUT",rule,403,1,who);
  assert.deepEqual(await send(root+"/subscriptions"),[]);
  await send(root+"/subscriptions","GET",undefined,403,null,editor);
  await send(root+"/subscriptions/unknown","PUT",{enabled:true,criticalOnly:false,quietFrom:0,quietUntil:0},404,1);
  await send(root,"GET",undefined,403,null,reader);
  await send(path+"/rule","PUT",{...rule,consecutive:0},400,1);
  await send(path+"/rule","PUT",rule,200,1);
  const opened=await scan();
  assert.equal(opened.state,"open");
  assert.equal(opened.reading.value,12);
  assert.deepEqual(await scan(),opened);
  const change=(input,watch,status=200)=>send(path+"/action","PUT",input,status,watch.revision,editor);
  const board=await send(base+"/dashboards","POST",{name:"Monitoring"},201);
  const dashboard=base+"/dashboards/"+board.id, markers=root+"/markers/"+board.id;
  const widget={id:randomUUID(),type:"kpi",interval:"total",metricId:metric.id,metricVersion:1,
    title:"Signal total",filterField:source.fields[0].id,layout:{x:0,y:0,width:4,height:4}};
  const page={id:randomUUID(),name:"Status",sections:[{id:randomUUID(),name:"Summary",widgets:[widget]}]};
  await send(dashboard+"/draft","PUT",{name:"Monitoring",pages:[page],from:"2028-01-01",to:"2028-02-01"},200,1);
  const visible=()=>send(markers,"GET",undefined,200,null,reader);
  assert.deepEqual(await visible(),[]);
  const current=(await send("")).find(p=>"/"+p.id===base);
  await send(dashboard+"/publish?audienceRevision="+current.revision,"POST",{},200,2);
  assert.deepEqual((await visible()).map(m=>m.kind).sort(),["active","raised"]);
  assert.deepEqual(await send(foreign+"/alerts/markers/"+board.id),[]);
  const ack=await change({action:"acknowledge"},opened);
  await change({action:"acknowledge"},opened,412);
  await change({action:"assign",assignee:user("reader")},ack,400);
  const assigned=await change({action:"assign",assignee:user("editor")},ack);
  assert.equal(assigned.assignee,user("editor"));
  await change({action:"comment",comment:"   "},assigned,400);
  const commented=await change({action:"comment",comment:"Under review"},assigned);
  await restart(false);
  assert.deepEqual(await scan(),commented);
  assert.equal((await send(path+"/history"))[0].comment,"Under review");
  assert.equal((await visible()).find(m=>m.kind==="active").evaluatedDay,yesterday.toISOString().slice(0,10));
  for(const entry of await visible()){
    assert.deepEqual(Object.keys(entry).sort(),["day","evaluatedDay","kind","metric","severity","version"]);
    assert.equal(entry.metric,metric.id);
  }
  const other=amount=>send(base+"/datasets/"+source.id+"/imports","POST",{batchId:randomUUID(),
    schemaVersion:1,mode:"upsert",rows:[{observedAt:yesterday.toISOString(),zone:"Other",amount}]});
  await other(null);
  await record(8);
  const uncertain=await scan();
  assert.equal(uncertain.reading.violation,null);
  assert.equal(uncertain.since,commented.since);
  assert.equal(uncertain.reading.streak,0);
  await restart(false);
  assert.deepEqual(await scan(),uncertain);
  assert.equal((await send(path+"/history"))[0].kind,"comment");
  await other(0);
  assert.equal((await scan()).state,"healthy");
  assert.deepEqual((await visible()).map(m=>m.kind).sort(),["raised","recovered"]);
  await send(path+"/history","GET",undefined,403,null,reader);
  await send(foreign+"/alerts/signals/1/history","GET",undefined,404);
  assert.deepEqual((await send(path+"/history")).map(e=>e.kind),
    ["recovered","comment","assign","acknowledge","raised","configured"]);
  await record(14);
  const again=await scan();
  const closed=await change({action:"resolve",comment:"Reviewed"},again);
  assert.deepEqual(await scan(),closed);
  await record(17);
  const corrected=await scan();
  assert.equal(corrected.state,"resolved");
  assert.equal(corrected.reading.value,17);
  assert.equal(corrected.revision,closed.revision+1);
  assert.deepEqual(await scan(),corrected);
  assert.equal((await send(path+"/history"))[0].kind,"resolve");
  const disabled=await send(path+"/rule","PUT",{...rule,enabled:false},200,corrected.revision);
  assert.equal((await scan()).state,"disabled");
  assert.equal(disabled.since,null);
  console.log("Alert evaluation, correction, lifecycle, replay and privacy passed");
}
