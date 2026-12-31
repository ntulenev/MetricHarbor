import assert from "node:assert/strict";

export async function reviews({send,base,reader,editor,foreign,restart,sql}){
  const listed=await send(base+"/dashboards");
  const board=listed.find(b=>b.design.name==="Monitoring");
  const page=board.design.pages[0];
  const field=page.sections[0].widgets[0].filterField;
  const values=["Central","East"];
  const selection={name:"Monthly review",dashboard:board.id,page:page.id,publication:board.revision,
    team:true,default:false,selection:{from:"2028-01-01",to:"2028-02-01",period:"fixed",filters:[{field,values}]}};
  const team=await send(base+"/views","POST",selection,201,null,editor);
  const root=base+"/reviews",url=root+"/"+team.id;
  const inventory=base+"/sharing-inventory";
  await send(inventory,"GET",undefined,403,null,editor);
  const scope=await send(inventory);
  assert.equal(scope.dashboards.find(d=>d.dashboard===board.id).revision,board.revision);
  assert.deepEqual(await send(inventory),scope);
  const enable={frequency:"monthly",enabled:true};
  const get=path=>send(path,"GET",undefined,200,null,editor);
  const news=()=>send(root+"/notifications","GET",undefined,200,null,reader);
  await send(root+"/inbox","GET",undefined,403,null,reader);
  await send(url,"PUT",enable,403,1,editor);
  await send(foreign+"/reviews/"+team.id,"PUT",enable,404,1);
  await send(url,"PUT",{...enable,frequency:"daily"},422,1);
  const created=await send(url,"PUT",enable,200,1);
  assert.equal(created.status,"scheduled");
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
  const queue=await get(root+"/inbox");
  assert.equal(queue.items.filter(item=>item.id===current.draft).length,1);
  const edition=base+"/editions/"+current.draft;
  const draft=await get(edition);
  assert.equal(draft.status,"draft");
  assert.equal(draft.selection.to,current.lastPeriod);
  assert.deepEqual(draft.selection.anyOf[field],values);
  assert.deepEqual(draft.readings[0].data.pageAnyOf.zone,values);
  await send(edition,"GET",undefined,404,null,reader);
  assert.deepEqual(await news(),{subscribed:false,items:[]});
  await send(root+"/notifications?enabled=true","POST",{},200,null,reader);
  assert.deepEqual((await news()).items,[]);
  await send(edition+"/publish","POST",{reason:"Checked all available values"},200,draft.revision,editor);
  assert.equal((await news()).items[0].id,current.draft);
  assert.equal((await get(root+"/inbox")).items.some(row=>row.id===current.draft),false);
  await send(root+"/notifications?enabled=false","POST",{},200,null,reader);
  assert.deepEqual((await news()).items,[]);
  const paused=await send(url,"PUT",{...enable,enabled:false},200,current.revision);
  const resumed=await send(url,"PUT",enable,200,paused.revision);
  assert.equal(resumed.draft,current.draft);
  assert.equal(resumed.next,current.next);
  await restart(false);
  assert.deepEqual((await get(root)).find(item=>item.view===team.id),resumed);
  await send(base+"/views/"+team.id,"PUT",{...selection,name:"Revised"},200,team.revision,editor);
  sql("update review_schedules set due_at=now() where view_id='"+team.id+"'");
  await restart(false);
  for(let i=0;i<100;i++){
    current=(await get(root)).find(item=>item.view===team.id);
    if(!current.cadence.enabled)break;
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.equal(current.status,"review");
  assert.equal(current.cadence.enabled,false);
  assert.equal(current.draft,resumed.draft);
  console.log("Recurring reviews, restart, permission checks, approval and opt-in notices passed");
}
