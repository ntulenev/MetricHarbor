import {savedViews} from "./live-views.mjs";
import {guidedSetup} from "./guided-setup.mjs";
import {reviews} from "./reviews.mjs";
import {publicAccess} from "./public-access.mjs";
import {alerts} from "./alerts.mjs";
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
    if(response.ok){
      if(/\/views\/[0-9a-f-]{36}$|\/public-approvals(?:\/preview)?$/.test(path)||path.endsWith("/views")&&method==="POST")
        assert.equal(response.headers.get("etag"),'"'+result.revision+'"',path);
      if(path.endsWith("/sharing-inventory"))assert.equal(response.headers.get("etag"),null);
    }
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
  assert.deepEqual((await send(quality+"/rules"))[0],{...saved,monitoredFrom:saved.latest.window.start,pendingPeriods:0});
  await configure(rule,412);
  const day=Date.parse(saved.latest.window.from);
  const observation=(service,offset=0)=>({service,quantity:4,observedAt:new Date(day+offset*86400000+3600000).toISOString()});
  const batch=(...rows)=>({batchId:randomUUID(),schemaVersion:1,mode:"upsert",rows});
  const deliver=body=>send(target+"/imports","POST",body);
  await deliver(batch(observation("East",-1)));
  const check=async()=>(await send(quality+"/check","POST",{})).find(x=>x.dataset===dataset.id);
  const old=await check();
  assert.equal(old.latest.status,"old_observations");
  const partial=batch(observation("East"));
  await deliver(partial);
  const checked=await check();
  assert.equal(checked.latest.status,"missing_groups");
  assert.deepEqual(checked.latest.missing,["West"]);
  assert.equal(checked.latest.batch,partial.batchId);
  console.log("Calendar rules, coverage, revisions and authorization passed");
  const issues=(closed=false)=>send(quality+"/issues?closed="+closed);
  const [issue]=await issues();
  const issuePath=quality+"/issues/"+issue.id;
  const history=()=>send(issuePath+"/history");
  const change=(input,revision,status=200,who=owner)=>send(issuePath,"PUT",input,status,revision,who);
  await deliver(partial);
  await check();
  assert.deepEqual(await issues(),[issue]);
  assert.equal((await history()).length,3);
  assert.deepEqual(await configure(rule,200,2),checked);
  assert.deepEqual(await issues(),[issue]);
  await send(quality+"/issues","GET",undefined,403,null,reader);
  await send(issuePath+"/history","GET",undefined,403,null,reader);
  await send(quality+"/check","POST",{},403,null,reader);
  const foreign="/"+projects.find(p=>p.slug==="engineering").id;
  await send(foreign+"/quality/issues/"+issue.id+"/history","GET",undefined,404);
  const user=subject=>sql("select id from users where subject='"+subject+"'");
  const changeRole=role=>sql("update memberships set role='"+role+"' where project_id='"+project.id+
    "' and user_id='"+user("editor")+"'");
  changeRole("editor");
  await alerts({send,base,reader,editor,user,foreign,restart});
  await savedViews({send,base,reader,editor,foreign});
  await reviews({send,base,reader,editor,foreign,restart,sql,origin});
  await configure(rule,403,2,editor);
  const ack={action:"acknowledge"};
  await change(ack,issue.revision,403,reader);
  const acknowledged=await change(ack,issue.revision,200,editor);
  assert.equal(acknowledged.state,"acknowledged");
  await change(ack,issue.revision,412);
  await change({action:"assign",assignee:user("reader")},acknowledged.revision,422);
  const assigned=await change({action:"assign",assignee:user("editor")},acknowledged.revision);
  const note="Private repair note";
  const comment={action:"comment",comment:note};
  const race=await Promise.all([comment,comment].map(async body=>{
    const r=await fetch(origin+"/api/v1/projects"+issuePath,{method:"PUT",body:JSON.stringify(body),
      headers:{authorization:"Bearer "+owner,"content-type":"application/json","if-match":String(assigned.revision)}});
    await r.json();
    return r.status;
  }));
  assert.deepEqual(race.sort(),[200,412]);
  await restart(false);
  assert.equal((await history())[0].comment,note);
  assert.equal((await history()).filter(e=>e.kind==="comment").length,1);
  assert.equal((await issues())[0].assignee,user("editor"));
  assert.equal((await issues())[0].state,"acknowledged");
  await send(quality+"/issues?cursor=-1","GET",undefined,400);

  // Simulate a scheduler starting after a missed period, then repair only the older slice.
  const prior=new Date(day-86400000).toISOString().slice(0,10);
  const filter=" where dataset_id='"+dataset.id+"'";
  sql("update quality_rules set first_period='"+prior+"',next_due=now()-interval '1 minute',"+
    "definition=jsonb_set(definition,'{Latest,Window,Start}',to_jsonb('"+prior+"'::text))"+filter);
  await restart(false);
  for(let i=0;i<60&&(await issues()).length!==2;i++)await new Promise(r=>setTimeout(r,100));
  const open=await issues();
  assert.equal(open.length,2);
  assert.ok(open.some(x=>x.evidence.window.start===prior));
  await deliver(batch(observation("West",-1)));
  await check();
  const remaining=await issues();
  assert.equal(remaining.length,1);
  assert.equal(remaining[0].id,issue.id);
  assert.equal(remaining[0].state,"acknowledged");
  assert.equal((await send(quality+"/rules"))[0].latest.batch,partial.batchId);
  const closed=await issues(true);
  assert.equal(closed.length,1);
  assert.equal(closed[0].state,"resolved");
  assert.equal(closed[0].evidence.window.start,prior);
  await deliver(batch(observation("West")));
  assert.equal((await check()).latest.status,"complete");
  assert.deepEqual(await issues(),[]);
  const resolved=(await history())[0];
  assert.equal(resolved.kind,"resolved");
  await change(comment,resolved.revision,412);
  assert.equal((await send(issuePath+"/history?limit=1&cursor=1"))[0].comment,note);
  const stricter=await configure({...rule,minimumRows:4},200,2);
  assert.equal(stricter.latest.status,"incomplete");
  await configure({...rule,period:"off",groups:[],groupField:null},200,stricter.revision);
  assert.deepEqual(await issues(),[]);
  assert.equal((await issues(true))[0].state,"retired");
  console.log("Issue deduplication, concurrent triage, authorization, restart and isolated recovery passed");
  const other=(await send(base+"/datasets")).find(x=>x.id!==dataset.id);
  await send(quality+"/rules/"+other.id,"PUT",{...rule,groups:[],groupField:null,minimumRows:1000},200,1);
  const grant=(subject,profile)=>send(base+"/integrations","POST",{subject,profile,datasets:[dataset.id],
    expires:new Date(Date.now()+3600000).toISOString()},201);
  const monitor=await token("monitoring"),viewer=await token("sample-reader"),writer=await token("sample-writer");
  const access=await grant("monitoring","monitor");
  await grant("sample-reader","viewer");
  await grant("sample-writer","writer");
  const feed=(who=monitor,query="",status=200)=>send(quality+"/events"+query,"GET",undefined,status,null,who);
  for(const who of [reader,viewer,writer])await feed(who,"",403);
  for(const resource of [quality+"/rules",quality+"/issues",issuePath+"/history",target,
    base+"/dashboards",base+"/metric-discovery"]){
    await send(resource,"GET",undefined,403,null,monitor);
  }
  await send(quality+"/check","POST",{},403,null,monitor);
  await change(ack,resolved.revision,403,monitor);
  await send(target+"/imports","POST",partial,403,null,monitor);
  for(const query of ["?cursor=-1","?limit=201","?limit=0"])await feed(monitor,query,400);
  const all=await feed();
  assert.ok(all.events.length>3);
  assert.ok((await feed(owner)).events.some(e=>e.dataset===other.id));
  assert.deepEqual((await feed(editor)).events,(await feed(owner)).events);
  assert.ok(all.events.every(e=>e.dataset===dataset.id));
  assert.ok(!JSON.stringify(all).includes(note));
  for(const event of all.events){
    assert.deepEqual(Object.keys(event).sort(),["at","dataset","finding","id","issue","kind","period"]);
    assert.ok(["opened","updated","resolved","retired","reopened"].includes(event.kind));
  }
  const first=await feed(monitor,"?limit=2");
  assert.ok(first.hasMore);
  assert.equal(first.nextCursor,first.events.at(-1).id);
  await restart(false);
  assert.deepEqual(await feed(monitor,"?limit=2"),first);
  let page=first;
  const collected=[...first.events];
  while(page.hasMore){
    page=await feed(monitor,"?limit=2&cursor="+page.nextCursor);
    assert.ok(page.events.length>0&&+page.events[0].id>+collected.at(-1).id);
    collected.push(...page.events);
  }
  assert.deepEqual(collected,all.events);
  assert.deepEqual(await feed(monitor,"?cursor="+page.nextCursor),
    {events:[],hasMore:false,nextCursor:page.nextCursor});
  assert.equal(collected.filter(e=>e.issue===issue.id&&e.kind==="resolved").length,1);
  await publicAccess({send,base,origin,reader,editor,viewer,writer,monitor});
  await send(base+"/integrations/"+access.id+"/revoke","POST",{},200,access.revision);
  await feed(monitor,"",404);
  console.log("Scoped monitoring, replay, cursor boundaries, public isolation and revocation passed");
  await guidedSetup({send,user,editor,reader});
});
