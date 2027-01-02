import assert from "node:assert/strict";
import {responseReader} from "./response-reader.mjs";

export async function reviews({send,base,reader,editor,foreign,restart,sql,origin}){
  const spec=await (await fetch(origin+"/openapi/v1.json")).json();
  const route="/api/v1/projects/{projectId}/reviews";
  const list=responseReader(spec,route);
  const updated=responseReader(spec,route+"/{view}","put");
  const listed=await send(base+"/dashboards");
  const board=listed.find(b=>b.design.name==="Monitoring");
  const page=board.design.pages[0];
  const field=page.sections[0].widgets[0].filterField;
  const values=["Central","East"];
  const selection={name:"Monthly review",dashboard:board.id,page:page.id,publication:board.revision,
    team:true,default:false,selection:{from:"2028-01-01",to:"2028-02-01",period:"fixed",filters:[{field,values}]}};
  const initial=await send(base+"/views","POST",{...selection,name:"Initial review",
    selection:{...selection.selection,filters:[{field,values:["Central"]}]}},201,null,editor);
  const team=await send(base+"/views/"+initial.id,"PUT",selection,200,initial.revision,editor);
  const root=base+"/reviews",url=root+"/"+team.id;
  const inventory=base+"/sharing-inventory";
  await send(inventory,"GET",undefined,403,null,editor);
  const scope=await send(inventory);
  assert.equal(scope.dashboards.find(d=>d.dashboard===board.id).revision,board.revision);
  assert.deepEqual(await send(inventory),scope);
  const cadence={frequency:"monthly",enabled:true};
  const enable={...cadence,viewRevision:team.revision,publication:team.publication};
  const get=path=>send(path,"GET",undefined,200,null,editor);
  const news=()=>send(root+"/notifications","GET",undefined,200,null,reader);
  await send(root+"/inbox","GET",undefined,403,null,reader);
  await send(url,"PUT",enable,403,1,editor);
  await send(foreign+"/reviews/"+team.id,"PUT",enable,404,1);
  await send(url,"PUT",{...enable,frequency:"daily"},422,1);
  await send(root+"/capacity","GET",undefined,403,null,reader);
  const empty=await get(root+"/capacity");
  assert.deepEqual(empty,{used:0,limit:200,weekly:54,monthly:13,annual:0,retentionDays:365,firstExpiry:null,
    plan:{drafts:0,published:0,withdrawn:0,corrections:0,runs:0,constraint:null,pauses:[]}});
  await send(url,"PUT",cadence,428,1);
  await send(url,"PUT",{...cadence,viewRevision:team.revision},428,1);
  await send(url,"PUT",{...enable,viewRevision:initial.revision},412,1);
  await send(url,"PUT",{...enable,publication:team.publication+1},412,1);
  assert.deepEqual(await get(root),[]);
  assert.equal((await get(root+"/inbox")).total,0);
  assert.equal((await get(root+"/capacity")).annual,0);
  await send(url+"/preview","POST",enable,403,1,editor);
  await send(url+"/preview","POST",enable,428);
  await send(url+"/preview","POST",enable,412,2);
  const projected=await send(url+"/preview","POST",enable,200,1);
  assert.equal(projected.plan.constraint,null);
  assert.equal(projected.plan.pauses[0].view,team.id);
  assert.deepEqual(await get(root),[]);
  const created=await send(url,"PUT",enable,200,1);
  assert.equal(sql("select due_at >= now()-interval '1 minute' from review_schedules where view_id='"+
    team.id+"'"),"t");
  assert.equal((await get(root+"/capacity")).annual,13);
  assert.equal(created.status,"scheduled");
  assert.ok(!("dispatchAt" in created));
  assert.equal(sql("select count(*) from review_schedules where definition ? 'DispatchAt'"),"0");
  assert.equal(updated(JSON.stringify(created)).draft,null);
  assert.equal(list(JSON.stringify(await get(root)))[0].draft,null);
  await send(url,"PUT",enable,412,1);
  await restart(false);
  let current;
  for(let i=0;i<100;i++){
    current=(await get(root)).find(item=>item.view===team.id);
    if(current.status!=="scheduled")break;
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.equal(current.status,"prepared",JSON.stringify(current));
  assert.ok(current.next<current.following);
  assert.equal(list(JSON.stringify(await get(root)))[0].draft,current.draft);
  const queue=await get(root+"/inbox");
  assert.equal(queue.items.filter(item=>item.id===current.draft).length,1);
  const edition=base+"/editions/"+current.draft;
  const draft=await get(edition);
  assert.equal(draft.status,"draft");
  assert.equal(draft.dashboardName,board.design.name);
  assert.equal(draft.viewName,team.name);
  assert.equal(draft.currentPublication,board.revision);
  const notice=queue.items.find(item=>item.id===draft.id);
  assert.equal(notice.viewName,team.name);
  assert.equal(notice.dashboardName,board.design.name);
  assert.equal(notice.from,draft.selection.from);
  assert.equal(notice.to,draft.selection.to);
  const usage=await get(root+"/capacity");
  assert.equal(usage.used,1);
  assert.equal(usage.plan.drafts,1);
  assert.equal(usage.plan.pauses.length,1);
  assert.equal(usage.plan.pauses[0].view,team.id);
  assert.equal(usage.plan.pauses[0].avoided,usage.plan.runs);
  assert.equal(usage.plan.pauses[0].constraint,null);
  assert.ok(usage.firstExpiry);
  assert.equal(draft.selection.to,current.lastPeriod);
  assert.deepEqual(draft.selection.anyOf[field],values);
  assert.deepEqual(draft.readings[0].data.pageAnyOf.zone,values);
  await send(edition,"GET",undefined,404,null,reader);
  assert.deepEqual(await news(),{subscribed:false,items:[],total:0,cursor:0,nextCursor:null});
  await send(root+"/inbox?cursor=-1","GET",undefined,400);
  await send(root+"/inbox?limit=201","GET",undefined,400);
  sql(`insert into report_editions(project_id,id,dashboard_id,page_id,publication,title,revision,status,
    captured_at,expires_at,incomplete,previous_id,definition)
    select project_id,seed.uuid,dashboard_id,page_id,publication,'Queue fixture',revision,status,
      captured_at-interval '1 minute',expires_at,incomplete,previous_id,
      jsonb_set(definition,'{Id,Value}',to_jsonb(seed.uuid))
    from report_editions cross join (select gen_random_uuid() uuid from generate_series(1,100)) seed
    where id='${draft.id}'`);
  const first=await get(root+"/inbox");
  assert.equal(first.total,101);
  assert.equal(first.cursor,0);
  assert.equal(first.nextCursor,50);
  const second=await get(root+"/inbox?cursor="+first.nextCursor);
  assert.equal(second.nextCursor,100);
  const last=await get(root+"/inbox?cursor="+second.nextCursor);
  assert.equal(last.items.length,1);
  assert.equal(last.nextCursor,null);
  assert.equal(new Set([...first.items,...second.items,...last.items].map(r=>r.id)).size,101);
  assert.equal((await get(root+"/inbox?cursor=101")).total,101);
  sql("delete from report_editions where title='Queue fixture' and dashboard_id='"+board.id+"'");
  await send(root+"/notifications?enabled=true","POST",{},200,null,reader);
  assert.deepEqual((await news()).items,[]);
  await send(edition+"/publish","POST",{reason:"Checked all available values"},200,draft.revision,editor);
  assert.equal((await news()).items[0].id,current.draft);
  assert.deepEqual((await news()).items[0].signals,[]);
  assert.equal((await get(root+"/inbox")).items.some(row=>row.id===current.draft),false);
  await send(root+"/notifications?enabled=false","POST",{},200,null,reader);
  assert.deepEqual((await news()).items,[]);
  const paused=await send(url,"PUT",{...cadence,enabled:false},200,current.revision);
  const resumed=await send(url,"PUT",enable,200,paused.revision);
  assert.equal(resumed.draft,current.draft);
  assert.equal(resumed.next,current.next);
  await restart(false);
  assert.deepEqual((await get(root)).find(item=>item.view===team.id),resumed);
  const member=subject=>base+"/members/"+sql("select id from users where subject='"+subject+"'");
  const change=async(subject,role,who)=>send(member(subject),"PUT",{role},200,(await send(base,"GET",
    undefined,200,null,who)).revision,who);
  await change("editor","admin");
  await change("owner","editor",editor);
  const lost=(await get(root)).find(item=>item.view===team.id);
  assert.equal(lost.status,"review");
  assert.equal(lost.draft,resumed.draft);
  assert.equal((await get(root+"/capacity")).annual,0);
  await change("owner","admin",editor);
  await change("editor","editor");
  assert.deepEqual((await get(root)).find(item=>item.view===team.id),lost);
  const confirmed=await send(url,"PUT",enable,200,lost.revision);
  assert.equal(confirmed.draft,resumed.draft);
  assert.equal(sql("select due_at>now() from review_schedules where view_id='"+team.id+"'"),"t");
  const dashboard=base+"/dashboards/"+board.id;
  const modified=await send(dashboard+"/draft","PUT",board.design,200,board.revision);
  assert.equal((await get(root+"/capacity")).annual,13);
  const publication=await send(dashboard+"/publish?audienceRevision="+(await send(base)).revision,
    "POST",{},200,modified.revision);
  const obsolete=(await get(root)).find(item=>item.view===team.id);
  assert.equal(obsolete.status,"review");
  assert.equal(obsolete.cadence.enabled,false);
  assert.equal(obsolete.draft,resumed.draft);
  assert.equal((await get(root+"/capacity")).annual,0);
  await send(url,"PUT",enable,412,obsolete.revision);
  await restart(false);
  assert.deepEqual((await get(root)).find(item=>item.view===team.id),obsolete);
  const revised=await send(base+"/views/"+team.id,"PUT",{...selection,name:"Revised",
    publication:publication.revision},200,team.revision,editor);
  current=(await get(root)).find(item=>item.view===team.id);
  assert.equal(current.status,"view changed");
  assert.equal(current.cadence.enabled,false);
  assert.equal(current.draft,resumed.draft);
  assert.equal((await get(root+"/capacity")).annual,0);
  assert.equal(sql("select due_at is null from review_schedules where view_id='"+team.id+"'"),"t");
  await send(url,"PUT",enable,412,resumed.revision);
  await send(url,"PUT",enable,412,current.revision);
  const reviewed={...cadence,viewRevision:revised.revision,publication:revised.publication};
  const repaired=await send(url,"PUT",reviewed,200,current.revision);
  assert.equal(repaired.draft,null);
  assert.equal((await send(url,"PUT",reviewed,200,repaired.revision)).draft,null);
  assert.equal(repaired.cadence.enabled,true);
  await send(base+"/views/"+team.id,"DELETE",undefined,200,revised.revision,editor);
  const removed=(await get(root)).find(item=>item.view===team.id);
  assert.equal(removed.status,"view deleted");
  assert.equal(removed.cadence.enabled,false);
  await send(url,"PUT",enable,404,removed.revision);
  await restart(false);
  assert.deepEqual((await get(root)).find(item=>item.view===team.id),removed);
  assert.equal((await get(root+"/capacity")).used,1);
  sql(`insert into review_schedules(project_id,view_id,owner_id,revision,definition)
    select project_id,seed.uuid,owner_id,revision,
      jsonb_set(jsonb_set(definition,'{View,Value}',to_jsonb(seed.uuid)),'{RetiredAt}',
        to_jsonb(now()-interval '1 day'))
    from review_schedules cross join (select gen_random_uuid() uuid from generate_series(1,30)) seed
    where view_id='${team.id}'`);
  const retired=await get(root);
  assert.equal(retired.length,25);
  assert.equal(retired[0].view,team.id);
  assert.equal((await get(root+"/capacity")).annual,0);
  console.log("Reviewed source pins, calendar dispatch, invalidation, bounded queues and opt-in notices passed");
}
