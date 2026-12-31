import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";

export async function savedViews({send,base,reader,editor,foreign}){
  const root=base+"/views";
  const get=(url,who=reader,status=200)=>send(url,"GET",undefined,status,null,who);
  const draft=(await get(base+"/dashboards")).find(b=>b.design.name==="Sales overview");
  const board=await get(base+"/dashboards/"+draft.id);
  const page=board.design.pages[0];
  const field=page.sections.flatMap(s=>s.widgets).find(w=>w.filterField).filterField;
  const list=root+"?dashboard="+board.id;
  const body={name:"My selection",dashboard:board.id,page:page.id,publication:board.revision,
    default:true,team:false,selection:{period:"fixed",from:"2028-02-01",to:"2028-03-01",
      filters:[{field,values:["north","south"]}]}};
  const create=(input,who=reader,status=201)=>send(root,"POST",input,status,null,who);
  const first=await create(body);
  const target=root+"/"+first.id;
  assert.equal(first.revision,1);
  assert.deepEqual((await get(target)).selection,body.selection);
  assert.deepEqual(await get(list),[first]);
  assert.deepEqual(await get(list,editor),[]);
  await get(target,editor,404);
  await get(foreign+"/views/"+first.id,undefined,404);
  await create({...body,publication:board.revision+1},reader,412);
  await create({...body,selection:{...body.selection,filters:[{field:randomUUID(),values:["x"]}]}},reader,422);
  const second=await create({...body,name:"New default"});
  assert.deepEqual((await get(list)).filter(v=>v.default).map(v=>v.id),[second.id]);
  await send(target,"PUT",body,412,first.revision,reader);
  const current=await get(target);
  const renamed=await send(target,"PUT",{...body,name:"Renamed",default:false},200,current.revision,reader);
  assert.equal(renamed.name,"Renamed");
  await send(target,"DELETE",undefined,404,renamed.revision,editor);
  await send(target,"DELETE",undefined,200,renamed.revision,reader);
  await get(target,reader,404);
  const star=root+"/favorites?dashboard="+board.id+"&selected=";
  await send(star+"true","POST",undefined,200,null,reader);
  assert.deepEqual(await get(root+"/favorites"),[board.id]);
  assert.deepEqual(await get(root+"/favorites",editor),[]);
  await send(star+"false","POST",undefined,200,null,reader);
  assert.deepEqual(await get(root+"/favorites"),[]);
  const shared={...body,team:true,default:false};
  await create(shared,reader,403);
  await create({...shared,default:true},editor,400);
  const team=await create(shared,editor);
  const link=root+"/"+team.id;
  assert.deepEqual(await get(link),team);
  assert.deepEqual((await get(list,editor)).map(v=>v.id),[team.id]);
  const copy=await create({...body,default:false});
  await send(link,"PUT",shared,403,team.revision,reader);
  await send(link,"DELETE",undefined,403,team.revision,reader);
  const updated=await send(link,"PUT",{...shared,name:"Updated"},200,team.revision,editor);
  assert.equal((await get(copyPath(copy))).name,body.name);
  await send(link,"DELETE",undefined,200,updated.revision,editor);
  await get(link,reader,404);
  assert.deepEqual(await get(copyPath(copy)),copy);
  function copyPath(view){return root+"/"+view.id;}
  console.log("Team views, editing, copy isolation and revocation passed");
  console.log("Account views, defaults, favorites and revision conflicts passed");
}
