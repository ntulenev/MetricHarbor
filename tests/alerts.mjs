import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";

export async function alerts({send,base,reader,editor,user,foreign}){
  const source=await send(base+"/datasets","POST",{key:"counters",name:"Daily counters",grain:"instant",
    timeZone:"UTC",fields:[{key:"zone",name:"Area",type:"text",required:true,keyPart:true},
    {key:"amount",name:"Amount",type:"number",required:true,keyPart:false}]},201);
  const yesterday=new Date();
  yesterday.setUTCDate(yesterday.getUTCDate()-1);
  yesterday.setUTCHours(12,0,0,0);
  const record=amount=>send(base+"/datasets/"+source.id+"/imports","POST",{batchId:randomUUID(),
    schemaVersion:1,mode:"upsert",rows:[{observedAt:yesterday.toISOString(),zone:"Central",amount}]});
  await record(12);
  await send(base+"/metrics","POST",{key:"signals",name:"Signals",owner:"Editor",description:"",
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
  const ack=await change({action:"acknowledge"},opened);
  await change({action:"acknowledge"},opened,412);
  await change({action:"assign",assignee:user("reader")},ack,400);
  const assigned=await change({action:"assign",assignee:user("editor")},ack);
  assert.equal(assigned.assignee,user("editor"));
  await change({action:"comment",comment:"   "},assigned,400);
  await change({action:"comment",comment:"Under review"},assigned);
  await record(1);
  assert.equal((await scan()).state,"healthy");
  await send(path+"/history","GET",undefined,403,null,reader);
  await send(foreign+"/alerts/signals/1/history","GET",undefined,404);
  assert.deepEqual((await send(path+"/history")).map(e=>e.kind),
    ["recovered","comment","assign","acknowledge","raised","configured"]);
  await record(14);
  const again=await scan();
  const closed=await change({action:"resolve",comment:"Reviewed"},again);
  assert.deepEqual(await scan(),closed);
  const disabled=await send(path+"/rule","PUT",{...rule,enabled:false},200,closed.revision);
  assert.equal((await scan()).state,"disabled");
  assert.equal(disabled.since,null);
  console.log("Alert evaluation, correction, lifecycle, replay and privacy passed");
}
