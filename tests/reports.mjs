import assert from "node:assert/strict";
import {responseReader} from "./response-reader.mjs";
import {randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
import {isolated} from "../build/isolated.mjs";
import {assignmentLifecycle,decisions,hiddenDecision} from "./decisions.mjs";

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
  const watchMetric=await send(base+"/metrics","POST",{key:"watch_only",name:"Watched",owner:"Editor",
    description:"",datasetId:source.id,valueField:"amount",dimensions:["zone"],precision:2,unit:"items",
    aggregation:"sum"},201);
  const watchPage={id:randomUUID(),name:"Watched page",sections:[{id:randomUUID(),name:"Alerts",
    widgets:[{...widget,id:randomUUID(),metricId:watchMetric.id,title:"Watched total"}]}]};
  const design={name:"Monitoring",pages:[page,watchPage],from:"2028-02-29",to:"2028-03-01"};
  await send(dashboard+"/draft","PUT",design,200,owner,1);
  const publish=()=>dashboard+"/publish?audienceRevision="+project.revision;
  await send(publish(),"POST",{},200,owner,2);
  const root=base+"/editions",path=root+"/"+randomUUID();
  const scope="?dashboard="+board.id+"&page="+page.id;
  const range=scope+"&publication=3&from=2028-02-29&to=2028-03-01";
  const selected=range+"&filter."+widget.filterField+"=Central";
  const spec=await (await fetch(origin+"/openapi/v1.json")).json();
  const readEdition=status=>responseReader(spec,"/api/v1/projects/{projectId}/editions/{id}","post",status);
  for(const body of [{filters:{[widget.filterField]:"Central"}},{previous:randomUUID()},
    {from:"2028-01-01"},[],null,false]){
    assert.equal((await send(path+range,"POST",body,400)).code,"invalid_request");
  }
  const malformed=await fetch(origin+"/api/v1/projects"+path+selected,{method:"POST",
    headers:{authorization:"Bearer "+owner,"content-type":"application/json"},body:"{"});
  assert.equal(malformed.status,400);
  await send(path,"GET",undefined,404);
  await send(path+selected.replace("filter.","filters."),"POST",{},400);
  await send(path+selected+"&previousId="+randomUUID(),"POST",{},400);
  await send(path+selected.replace("filter.","Filter."),"POST",{},422);
  await send(path+selected+"&FILTER."+widget.filterField+"=East","POST",{},422);
  await send(path+selected,"POST",{},403,reader);
  await send(path+range+"&filter."+randomUUID()+"=East","POST",{},422);
  await send(path+range.replace("publication=3","publication=2"),"POST",{},412);
  async function simultaneous(target){
    const replies=await Promise.all([editor,owner].map(who=>fetch(origin+"/api/v1/projects"+target,{
      method:"POST",headers:{authorization:"Bearer "+who,"content-type":"application/json"},body:"{}"})));
    assert.deepEqual(replies.map(r=>r.status).sort(),[200,201]);
    const pair=await Promise.all(replies.map(async reply=>{
      const edition=readEdition(reply.status)(await reply.text());
      assert.equal(reply.headers.get("etag"),'"'+edition.revision+'"');
      const expected=reply.status===201?"/api/v1/projects"+target.split("?")[0]:null;
      assert.equal(reply.headers.get("location"),expected);
      return edition;
    }));
    assert.deepEqual(pair[0],pair[1]);
    return pair[0];
  }
  const draft=await simultaneous(path+selected);
  await send(path+selected.replace("filter.","fIlter."),"POST",{},422);
  await send(path+selected,"POST",{filters:{}},400);
  assert.equal((await send(path+selected,"POST")).id,draft.id);
  const copies=count=>range+("&filter."+widget.filterField+"=Central").repeat(count);
  assert.equal((await send(path+copies(50),"POST",{})).id,draft.id);
  await send(path+copies(51),"POST",{},400);
  assert.equal(draft.dashboardName,design.name);
  assert.equal(draft.readings[0].grouped,false);
  await send(path+selected+"&interval=day","POST",{},422);
  await send(path+selected+"&groupBy=zone","POST",{},422);
  await send(path+selected+"&interval=total&interval=day","POST",{},422);
  assert.equal((await send(path+selected+"&filter."+widget.filterField+"=Central","POST",{})).id,draft.id);
  assert.equal(draft.status,"draft");
  assert.equal(draft.incomplete,false);
  const exact=edition=>edition.readings[0].data.points[0].exactValue;
  assert.equal(exact(draft),"20");
  assert.equal(draft.readings[0].presentation.type,"kpi");
  assert.equal(draft.readings[0].presentation.sectionName,"Summary");
  assert.deepEqual(draft.readings[0].layout,widget.layout);
  assert.equal(draft.readings[0].data.sourceToken,null);
  assert.equal(draft.readings[0].data.filters.zone,"Central");
  assert.deepEqual(await send(root+scope,"GET",undefined,200,reader),[]);
  const catalog=root+"/catalog";
  const list=(suffix="")=>send(catalog+suffix,"GET",undefined,200,reader);
  const hidden=await list("?status=draft");
  assert.equal(hidden.total,0);
  assert.deepEqual(hidden.sources,[]);
  assert.deepEqual(hidden.views,[]);
  const pending=await send(catalog+scope+"&status=draft");
  const catalogReader=responseReader(spec,"/api/v1/projects/{projectId}/editions/catalog");
  catalogReader(JSON.stringify(pending));
  assert.equal(pending.total,1);
  assert.equal(pending.items[0].id,draft.id);
  assert.deepEqual(pending.items[0].filters,{[widget.filterField]:["Central"]});
  assert.deepEqual(pending.items[0].selectionLabels,{[widget.filterField]:"Area"});
  assert.equal((await list("?q=central")).total,0);
  assert.equal((await send(catalog+"?q=central")).total,1);
  for(const key of ["readings","selection","definition","reason"]) assert.ok(!(key in pending.items[0]));
  for(const query of ["?order=bad","?limit=0","?q=a&q=b","?from=2028-03-01&to=2028-02-29",
    "?from=03/01/2028","?to=2028-3-1","?from=2028-02-30","?from=2028-02-29%20","?to="])
    await send(catalog+query,"GET",undefined,400);
  await send(path,"GET",undefined,404,reader);
  await send(path+"?live=true","GET",undefined,404,reader);
  // An unreferenced capture ID remains reserved beyond expiry, physical purge and restart.
  const retired=root+"/"+randomUUID();
  const abandoned=await send(retired+selected,"POST",{},201);
  sql("update report_editions set expires_at=now() where id='"+abandoned.id+"'");
  await send(retired+range,"POST",{},409);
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
  const retiredReport=root+"/"+randomUUID();
  const retiring=await send(retiredReport+selected,"POST",{},201);
  const publishedOnce=await send(retiredReport+"/publish","POST",{},200,editor,retiring.revision);
  sql("update report_editions set expires_at=now() where id='"+retiring.id+"'");
  await send(root+"/"+randomUUID()+range,"POST",{},201);
  for(const previous of [retired,retiredReport]){
    assert.equal(sql("select count(*) from report_editions where id='"+previous.split("/").at(-1)+"'"),"0");
    await send(previous+selected,"POST",{},409);
    await send(previous+range,"POST",{},409);
    await send(previous,"GET",undefined,404,reader);
  }
  await send(retired+"/publish","POST",{},404,editor,abandoned.revision);
  await send(retiredReport+"/withdraw","POST",{},404,editor,publishedOnce.revision);
  await send(path+"/publish","POST",{},412,editor,draft.revision);
  assert.equal(approved.status,"published");
  const work=await decisions({base,send,sql,owner,editor,reader,edition:draft.id,widget:widget.id});
  const queuePath="/api/v1/projects/{projectId}/decisions";
  const queueReader=responseReader(spec,queuePath);
  const queue=queueReader(JSON.stringify(await send(work.root+"?closed=false&limit=10", "GET",undefined,200,editor)));
  assert.equal(queue.total,1);
  const eligible=await send(base+"/workspace/health","GET",undefined,200,editor);
  assert.ok(eligible.owners.some(m=>m.id===work.assignment.owner&&m.name));
  const capturedOptions=await send(catalog+"?status=published&limit=200","GET",undefined,200,editor);
  assert.ok(capturedOptions.items.some(r=>r.id===draft.id));
  await assignmentLifecycle({work,send,origin,editor,owner,sql,base,token,dataset:source.id});
  const originalWork=await send(work.path);
  const publicReading=await send(path,"GET",undefined,200,reader);
  assert.ok(!JSON.stringify(publicReading).includes(work.payload.note));
  assert.deepEqual(publicReading.readings,approved.readings);
  assert.equal(publicReading.revision,approved.revision);
  assert.equal(exact(await send(path,"GET",undefined,200,reader)),"20");
  assert.equal(exact(await send(path+"?live=true","GET",undefined,200,reader)),"22");
  assert.equal((await send(root+scope,"GET",undefined,200,reader)).length,1);
  const empty=root+"/"+randomUUID();
  const missing=await send(empty+selected.replace("Central","West"),"POST",{},201);
  assert.equal(missing.incomplete,true);
  await send(empty+"/publish","POST",{reason:"  "},400,editor,missing.revision);
  const accepted=await send(empty+"/publish","POST",{reason:"Late delivery"},200,editor,missing.revision);
  assert.equal(accepted.reason,"Late delivery");
  assert.equal(accepted.incomplete,true);
  const updated=root+"/"+randomUUID();
  await send(updated+selected.replace("Central","East")+"&previous="+draft.id,"POST",{},409);
  const corrected=await simultaneous(updated+selected+"&previous="+draft.id);
  await send(updated+selected+"&previous="+draft.id+"&interval=day","POST",{},422);
  await send(updated+selected,"POST",{},409);
  const summary=(await send(root+scope)).find(item=>item.id===corrected.id);
  assert.equal(summary.dashboardName,design.name);
  assert.equal(summary.currentPublication,3);
  assert.equal(summary.from,"2028-02-29");
  assert.equal(summary.to,"2028-03-01");
  assert.equal(summary.previous,draft.id);
  assert.equal(corrected.previous,draft.id);
  const correctedWork={...work.payload,edition:corrected.id,note:"Use corrected figures"};
  await send(work.root,"POST",correctedWork,404);
  assert.equal(corrected.originalAvailable,true);
  assert.deepEqual(summary.selection,corrected.selection);
  assert.deepEqual(summary.selectionLabels,{[widget.filterField]:"Area"});
  // Simulate an existing pre-upgrade row rebound to a different filter under the same ID.
  const replaceSelection=zone=>sql("update report_editions set definition=jsonb_set(definition,"+
    "'{Selection,Filters,"+widget.filterField+"}',to_jsonb('"+zone+"'::text)) where id='"+draft.id+"'");
  replaceSelection("East");
  assert.equal((await send(updated)).originalAvailable,false);
  assert.equal((await send(updated+selected+"&previous="+draft.id,"POST",{})).originalAvailable,false);
  await send(updated+"/publish","POST",{},404,editor,corrected.revision);
  replaceSelection("Central");
  assert.equal(exact(corrected),"22");
  await send(updated+"/publish","POST",{},200,editor,corrected.revision);
  const independent=await send(work.root,"POST",correctedWork,201);
  assert.notEqual(independent.source.edition,originalWork.source.edition);
  assert.equal((await send(work.root+"?limit=1")).nextCursor,1);
  assert.equal((await send(work.path)).note,work.payload.note);
  const found=await list(scope+"&from=2028-02-29&to=2028-03-01&correction=true&incomplete=false");
  assert.deepEqual(found.items.map(row=>row.id),[corrected.id]);
  assert.equal(found.items[0].previous,draft.id);
  assert.equal((await list("?q="+corrected.id)).total,1);
  const firstPage=await list("?limit=2");
  catalogReader(JSON.stringify(firstPage));
  assert.equal(firstPage.total,3);
  assert.equal(firstPage.nextCursor,2);
  assert.equal(new Set([...firstPage.items,...(await list("?cursor=2")).items].map(row=>row.id)).size,3);
  assert.equal(exact(await send(updated,"GET",undefined,200,reader)),"22");
  assert.equal(exact(await send(path,"GET",undefined,200,reader)),"20");
  await send(path+"/withdraw","POST",{},403,reader,approved.revision);
  await send(path+"/withdraw","POST",{},412,editor,draft.revision);
  const withdrawn=await send(path+"/withdraw","POST",{},200,editor,approved.revision);
  assert.equal(withdrawn.status,"withdrawn");
  const capacity=await send(base+"/reviews/capacity");
  assert.equal(capacity.plan.withdrawn,1);
  assert.equal(capacity.plan.corrections,1);
  assert.equal(capacity.used,capacity.plan.drafts+capacity.plan.published+capacity.plan.withdrawn);
  await hiddenDecision(send,work.root,originalWork);
  assert.deepEqual((await send(work.root)).items,[independent]);
  await send(path+"/publish","POST",{},400,editor,withdrawn.revision);
  await send(path,"GET",undefined,404,reader);
  await send(path+"?live=true","GET",undefined,404,reader);
  assert.equal(exact(await send(updated,"GET",undefined,200,reader)),"22");
  assert.equal((await send(updated,"GET",undefined,200,reader)).originalAvailable,false);
  assert.equal((await list("?status=withdrawn")).total,0);
  assert.equal((await list()).total,2);
  // Expiry must not turn a retained correction's original into a reusable request ID.
  const secondPath=root+"/"+randomUUID();
  const second=await send(secondPath+selected,"POST",{},201);
  await send(secondPath+"/publish","POST",{},200,editor,second.revision);
  const expiring=await send(work.root,"POST",{...work.payload,edition:second.id},201);
  const linkedPath=root+"/"+randomUUID();
  const linked=await send(linkedPath+selected+"&previous="+second.id,"POST",{},201);
  await send(linkedPath+"/publish","POST",{},200,editor,linked.revision);
  sql("update report_editions set expires_at=now()-interval '1 minute' where id='"+second.id+"'");
  await send(secondPath,"GET",undefined,404,reader);
  await hiddenDecision(send,work.root,expiring);
  assert.ok(!(await list()).items.some(row=>secondPath.endsWith(row.id)));
  await send(secondPath+selected.replace("Central","East"),"POST",{},409);
  await send(root+"/"+randomUUID()+range,"POST",{},201);
  assert.equal(sql("select count(*) from report_editions where id='"+second.id+"'"),"0");
  assert.equal(sql("select count(*) from report_decisions where id='"+expiring.id+"'"),"0");
  await send(secondPath+selected,"POST",{},409);
  const retained=await send(linkedPath,"GET",undefined,200,reader);
  assert.equal(retained.originalAvailable,false);
  assert.equal(retained.previous,second.id);
  assert.equal(exact(retained),"22");
  const other="/"+projects.find(p=>p.slug==="engineering").id;
  await send(other+"/editions/"+corrected.id,"GET",undefined,404,reader);
  assert.equal((await send(other+"/decisions?edition="+corrected.id)).total,0);
  await send(other+"/decisions/"+independent.id,"GET",undefined,404);
  await send(other+"/decisions","POST",correctedWork,404);
  await send(updated,"GET",undefined,403,await token("sample-reader"));
  await send(catalog,"GET",undefined,403,await token("sample-reader"));
  assert.equal((await send(other+"/editions/catalog?q="+corrected.id,"GET",undefined,200,reader)).total,0);
  // A capture from before presentation metadata still opens from the catalog.
  sql("update report_editions set definition=(definition-'DashboardName') #- '{Readings,0,Presentation}' "+
      "where id='"+linked.id+"'");
  const older=(await list("?q="+linked.id)).items.find(item=>item.id===linked.id);
  assert.equal(older.dashboardName,design.name);
  assert.equal(exact(await send(linkedPath,"GET",undefined,200,reader)),"22");
  // Distinguish current signals from capture-time coverage and other pages on the same board.
  const health=base+"/quality";
  const rule=await send(health+"/rules/"+source.id,"PUT",{period:"daily",graceHours:0,
    minimumRows:1,groupField:"zone",groups:["Nearby","Remote"]},200,owner,1);
  const start=rule.latest.window.from.slice(0,10),end=rule.latest.window.until.slice(0,10);
  const deliver=zone=>send(base+"/datasets/"+source.id+"/imports","POST",{batchId:randomUUID(),
    schemaVersion:1,mode:"upsert",rows:[{observedAt:start+"T10:00:00Z",zone,amount:2}]});
  await deliver("Nearby");
  await send(health+"/check","POST",{});
  await send(base+"/alerts/watch_only/1/rule","PUT",{kind:"above",threshold:0,enabled:true,
    severity:"critical",windowDays:1,consecutive:1,recovery:1},200,owner,1);
  await send(base+"/alerts/check","POST",{});
  const day=range.replace("2028-02-29",start).replace("2028-03-01",end);
  const captured=async(period,zone)=>send(root+"/"+randomUUID()+period+"&filter."+widget.filterField+
    "="+zone,"POST",{},201);
  const otherPage=await captured(day,"Nearby");
  const affected=await captured(day.replace(page.id,watchPage.id),"Remote");
  const outside=await captured(day.replace(page.id,watchPage.id).replace("from="+start,
    "from=2001-01-01").replace("to="+end,"to=2001-01-02"),"Remote");
  const inbox=async()=>new Map((await send(base+"/reviews/inbox")).items.map(entry=>[entry.id,entry]));
  const before=await inbox();
  assert.deepEqual(before.get(otherPage.id).signals,[]);
  assert.deepEqual(before.get(otherPage.id).selection,otherPage.selection);
  assert.deepEqual(before.get(otherPage.id).selectionLabels,{[widget.filterField]:"Area"});
  assert.deepEqual(before.get(outside.id).signals,[]);
  const [signal]=before.get(affected.id).signals;
  assert.equal(signal.metric,"watch_only");
  assert.equal(signal.from,start);
  assert.equal(signal.alertSince,start);
  assert.ok(signal.issue);
  const operational=await send(work.root,"POST",{...correctedWork,issue:signal.issue},201);
  assert.equal(operational.issue,signal.issue);
  const pinned=await send(base+"/metrics/"+corrected.readings[0].data.metricKey+"?version=1","GET",undefined,200,editor);
  assert.equal(pinned.schema.id,source.id);
  assert.equal((await send(health+"/issues?closed=false")).filter(i=>i.id===signal.issue).length,1);
  await send(work.root,"POST",{...correctedWork,issue:randomUUID()},404);
  assert.equal(before.get(affected.id).incomplete,true);
  await deliver("Remote");
  await send(health+"/check","POST",{});
  const after=(await inbox()).get(affected.id);
  await send(work.root,"POST",{...correctedWork,issue:signal.issue},412);
  assert.equal((await send(work.root+"/"+operational.id)).issue,signal.issue);
  assert.equal(after.incomplete,true);
  assert.equal(after.hasIssues,false);
  assert.equal(after.hasAlerts,true);
  console.log("Review signals match the captured metric, group and period without rewriting coverage");
  await send(dashboard+"/draft","PUT",design,200,owner,3);
  const active=(await send("")).find(p=>p.id===project.id);
  await send(dashboard+"/publish?audienceRevision="+active.revision,"POST",{},200,owner,4);
  await send(updated+"?live=true","GET",undefined,412,reader);
  assert.equal((await send(updated,"GET",undefined,200,reader)).currentPublication,5);
  const historical=(await send(root+scope,"GET",undefined,200,reader)).find(row=>row.id===corrected.id);
  assert.equal(historical.currentPublication,5);
  assert.equal(historical.publication,3);
  assert.equal((await send(work.root+"?edition="+corrected.id)).total,2);
  assert.equal(exact(await send(updated,"GET",undefined,200,reader)),"22");
  assert.equal(sql("select count(*) from audit_entries where action='report.withdraw'"),"1");
  sql("update report_editions set expires_at=now()-interval '1 minute' where id='"+missing.id+"'");
  await send(empty,"GET",undefined,404);
  const daily={...widget,id:randomUUID(),type:"line",interval:"day",groupBy:"zone",
    analysis:{mode:"cumulative",weekdays:[1,2,3,4,5],holidays:["2028-02-25"]},
    layout:{x:0,y:0,width:7,height:5}};
  const trend={...widget,id:randomUUID(),title:"Trend",comparePrevious:true,analysis:{sparkline:true},
    layout:{x:7,y:0,width:5,height:4}};
  const nextPage={...page,id:randomUUID(),sections:[{...page.sections[0],widgets:[daily,trend]}]};
  await send(dashboard+"/draft","PUT",{...design,pages:[nextPage]},200,owner,5);
  await send(dashboard+"/publish?audienceRevision="+active.revision,"POST",{},200,owner,6);
  await send(updated,"GET",undefined,404,reader);
  await hiddenDecision(send,work.root,independent);
  assert.equal((await send(work.root)).total,0);
  console.log("Decision races, reassignment, privacy, issue reuse, archive and source retention passed");
  await send(root+scope,"GET",undefined,404,reader);
  assert.equal((await list(scope)).total,0);
  assert.ok(!(await list()).sources.some(source=>source.page===page.id));
  const dailyPath=root+"/"+randomUUID();
  const nextRange=selected.replace(page.id,nextPage.id).replace("publication=3","publication=7")
    .replace("from=2028-02-29","from=2028-02-28");
  const calendar=await send(dailyPath+nextRange,"POST",{},201);
  assert.equal(calendar.incomplete,true);
  assert.deepEqual(calendar.readings[0].data.points.map(p=>[p.date,p.exactValue]),
    [["2028-02-28",null],["2028-02-29","22"]]);
  await send(dailyPath+"/publish","POST",{reason:"Only one reporting day"},200,editor,calendar.revision);
  const stored=await send(dailyPath,"GET",undefined,200,reader);
  const [line,kpi]=stored.readings;
  assert.equal(line.presentation.type,"line");
  assert.equal(kpi.presentation.type,"kpi");
  assert.equal(line.presentation.sectionIndex,0);
  for(const key of ["annotations","detail","record","sourceToken","filters"])
    assert.ok(!(key in line.presentation));
  assert.equal(line.calculation.groupBy,"zone");
  assert.equal(line.calculation.aggregation,"sum");
  assert.equal(line.calculation.analysis.mode,"cumulative");
  assert.deepEqual(line.calculation.analysis.weekdays,daily.analysis.weekdays);
  assert.deepEqual(line.calculation.analysis.holidays,daily.analysis.holidays);
  assert.equal(line.data.points[0].gap,true);
  assert.equal(line.data.points[1].gap,undefined);
  assert.equal(line.data.points[1].group,"Central");
  assert.equal(kpi.calculation.comparePrevious,true);
  assert.equal(kpi.calculation.analysis.sparkline,true);
  assert.equal(kpi.data.previous.from,"2028-02-26");
  assert.equal(kpi.data.sparkline[0].exactValue,"22");
  await send(base+"/datasets/"+source.id+"/imports","POST",{batchId:randomUUID(),
    schemaVersion:1,mode:"upsert",rows:[{observedAt:"2028-02-28T11:00:00Z",zone:"Central",amount:23}]});
  const calculated=await send(dailyPath+"?live=true","GET",undefined,200,reader);
  assert.deepEqual(calculated.readings[0].data.points.map(p=>p.exactValue),["23","45"]);
  assert.deepEqual(calculated.readings[1].data.sparkline.map(p=>p.exactValue),["23","22"]);
  assert.deepEqual((await send(dailyPath)).readings,stored.readings);
  sql("delete from memberships where project_id='"+project.id+
      "' and user_id=(select id from users where subject='reader')");
  await send(dailyPath,"GET",undefined,404,reader);
  await send(catalog,"GET",undefined,404,reader);
  await send(root+scope.replace(page.id,nextPage.id),"GET",undefined,404,reader);
  // Populate only this isolated project, then race two distinct requests for the last slot.
  const occupied=()=>Number(sql("select count(*) from report_editions where expires_at>now() and project_id='"+
    project.id+"'"));
  sql(`insert into report_editions(project_id,id,dashboard_id,page_id,publication,title,revision,status,
    captured_at,expires_at,incomplete,previous_id,definition)
    select project_id,seed.uuid,dashboard_id,page_id,publication,title,revision,status,captured_at,
    expires_at,incomplete,previous_id,jsonb_set(definition,'{Id,Value}',to_jsonb(seed.uuid))
    from report_editions cross join (select gen_random_uuid() uuid from generate_series(1,${199-occupied()})) seed
    where id='${calendar.id}'`);
  assert.equal(occupied(),199);
  const scheduled=await send(base+"/views","POST",{name:"Review period",team:true,default:false,
    dashboard:board.id,page:nextPage.id,publication:7,
    selection:{from:"2028-02-01",to:"2028-03-01",period:"fixed",filters:[]}},201);
  const configure=await send(base+"/reviews/"+scheduled.id,"PUT",{enabled:true,frequency:"weekly",
    viewRevision:scheduled.revision,publication:scheduled.publication},
    409,owner,1);
  assert.equal(configure.code,"report_capacity");
  assert.deepEqual(await send(base+"/reviews"),[]);
  const race=await Promise.all([owner,editor].map(async who=>{
    const url=root+"/"+randomUUID()+nextRange;
    const response=await fetch(origin+"/api/v1/projects"+url,{method:"POST",
      headers:{authorization:"Bearer "+who,"content-type":"application/json"},body:"{}"});
    const result=await response.json();
    if(response.ok)assert.equal(response.headers.get("etag"),'"'+result.revision+'"');
    return {url,status:response.status,result};
  }));
  assert.deepEqual(race.map(r=>r.status).sort(),[201,409]);
  const loser=race.find(r=>r.status===409);
  const winner=race.find(r=>r.status===201);
  assert.equal(loser.result.code,"report_capacity");
  assert.equal(occupied(),200);
  const atLimit=await send(base+"/reviews/capacity");
  assert.equal(atLimit.used,200);
  assert.equal(atLimit.plan.drafts+atLimit.plan.published+atLimit.plan.withdrawn,atLimit.used);
  assert.equal(atLimit.plan.runs,0);
  const visible=await send(catalog+"?limit=200");
  assert.ok(visible.total<atLimit.used,"Retired pages occupy slots without appearing in search");
  assert.equal(new Set(visible.items.map(row=>row.id)).size,visible.total);
  const lookup=catalog+"?q="+winner.result.id;
  assert.deepEqual((await send(lookup)).items.map(item=>item.id),[winner.result.id]);
  assert.deepEqual(await send(winner.url,"POST",{}),winner.result);
  sql("update report_editions set expires_at=now() where id='"+winner.result.id+"'");
  await send(loser.url,"POST",{},201);
  assert.equal(occupied(),200);
  assert.equal(sql("select count(*) from report_editions where id='"+winner.result.id+"'"),"0");
  assert.equal((await send(lookup)).total,0);
  console.log("Atomic last slot, identical retries, canonical selection and expiration passed");
  console.log("Linked corrections, withdrawal, approval audit, scope and expiration passed");
  console.log("Report approval, stale revisions and incomplete captures passed");
  console.log("Published page capture, exact values, restart, replay, corrections and draft privacy passed");
});
