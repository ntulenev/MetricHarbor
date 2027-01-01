import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";

export async function decisions({base,send,sql,owner,editor,reader,edition,widget}){
  const root=base+"/decisions",note="Check the captured value";
  const member=subject=>sql("select id from users where subject='"+subject+"'");
  const payload={edition,widget,point:0,note};
  await send(root,"POST",payload,403,reader);
  await send(root,"GET",undefined,403,reader);
  await send(root,"POST",{...payload,point:1},400);
  await send(root,"POST",{...payload,widget:randomUUID()},400);
  await send(root,"POST",{...payload,point:null},400);
  const first=await send(root,"POST",payload,201,editor);
  assert.deepEqual(first.source,{edition,widget,point:0});
  assert.equal(first.actor,member("editor"));
  const path=root+"/"+first.id;
  const change=(input,revision,status=200,who=owner)=>send(path,"PUT",input,status,who,revision);
  const assignment={action:"assign",owner:member("editor"),due:"2028-03-05"};
  await change(assignment,undefined,428);
  await change(assignment,1,403,reader);
  await change({...assignment,owner:member("reader")},1,422);
  assert.equal((await change(assignment,1)).owner,assignment.owner);
  await change(assignment,1,412);
  const filter="?owner="+assignment.owner+"&closed=false&edition="+edition+"&through=";
  assert.equal((await send(root+filter+"2028-03-04")).total,0);
  assert.equal((await send(root+filter+assignment.due)).total,1);
  const updated=await change({...assignment,owner:member("owner")},2,200,editor);
  assert.equal(updated.revision,3);
  assert.equal((await send(root+filter+assignment.due)).total,0);
  assert.equal((await change({action:"close"},3)).closed,true);
  assert.equal((await send(root+"?closed=true")).total,1);
  assert.equal((await change({action:"reopen"},4)).closed,false);
  const history=await send(path+"/history?limit=2");
  await send(path+"/history?cursor=0&cursor=1","GET",undefined,400);
  await send(root+"?through=03%2F05%2F2028","GET",undefined,400);
  await send(root+"?through=","GET",undefined,400);
  await send(root+"?closed=true&closed=false","GET",undefined,400);
  assert.deepEqual(history.items.map(r=>r.action),["reopen","close"]);
  assert.equal(history.total,5);
  assert.equal(history.nextCursor,2);
  assert.deepEqual((await send(path+"/history?cursor=2")).items.map(r=>r.revision),[3,2,1]);
  assert.equal((await send(path)).note,note);
  for(const item of [path,path+"/history"]) await send(item,"GET",undefined,403,reader);
  return {root,path,change,assignment,payload};
}

export async function assignmentLifecycle({work,send,origin,editor,owner,sql,base,token,dataset}){
  const {root,path,assignment,change}=work;
  const statuses=await Promise.all([owner,editor].map(async who=>{
    const response=await fetch(origin+"/api/v1/projects"+path,{method:"PUT",
      headers:{authorization:"Bearer "+who,"content-type":"application/json","if-match":'"5"'},
      body:JSON.stringify(assignment)});
    await response.json();
    return response.status;
  }));
  assert.deepEqual(statuses.sort(),[200,412]);
  assert.equal((await send(path+"/history")).total,6);
  const project=base.slice(1);
  const member="project_id='"+project+"' and user_id='"+assignment.owner+"'";
  sql("delete from memberships where "+member);
  try{
    for(const url of [root,path,path+"/history"])await send(url,"GET",undefined,404,editor);
    await change({action:"close"},6,404,editor);
    await change({...assignment,due:"2028-03-06"},6,422);
    const replacement=sql("select id from users where subject='owner'");
    const next=await change({...assignment,owner:replacement},6);
    assert.equal(next.owner,replacement);
    assert.equal((await send(path+"/history")).items[1].owner,assignment.owner);
    assert.equal((await send(root+"?owner="+assignment.owner)).total,0);
    assert.equal((await change({action:"release"},7)).owner,null);
  }finally{
    sql("insert into memberships(project_id,user_id,role) values('"+project+"','"+assignment.owner+"','editor')");
  }
  sql("update projects set archived=true where project_id='"+project+"'");
  try{
    for(const url of [root,path,path+"/history"])await send(url,"GET",undefined,403);
    await change({action:"close"},8,409);
  }finally{
    sql("update projects set archived=false where project_id='"+project+"'");
  }
  assert.equal((await send(path)).revision,8);
  const grant=await send(base+"/integrations","POST",{subject:"sample-reader",profile:"viewer",datasets:[dataset],
    expires:new Date(Date.now()+3600000).toISOString()},201);
  assert.ok(grant.id);
  const service=await token("sample-reader");
  for(const url of [root,path,path+"/history"])await send(url,"GET",undefined,403,service);
  await send(root,"POST",work.payload,403,service);
  await change({action:"close"},8,403,service);
  const anonymous=await fetch(origin+"/api/v1/projects"+root);
  assert.equal(anonymous.status,401);
  assert.ok(!(await anonymous.text()).includes(work.payload.note));
  assert.equal(sql("select count(*) from audit_entries where action like 'decision.%'"),"8");
  assert.equal(sql("select count(*) from audit_entries a where row_to_json(a)::text like '%"+
    work.payload.note+"%'"),"0");
}

export async function hiddenDecision(send,root,decision){
  const path=root+"/"+decision.id;
  assert.equal((await send(root+"?edition="+decision.source.edition)).total,0);
  await send(path,"GET",undefined,404);
  await send(path+"/history","GET",undefined,404);
  await send(path,"PUT",{action:"close"},404,undefined,decision.revision);
  await send(root,"POST",{...decision.source,note:"Another check"},404);
}
