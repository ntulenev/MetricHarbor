import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";

const supported=new Map([
  ["v2.0.0",14],["v2.1.0",17],["v2.2.0",19],["v2.3.0-rc.6",20],
  ["v2.4.0-rc.1",20],["v2.5.0-rc.1",20],["v2.6.0-rc.1",20],["v2.7.0-rc.1",23],
  ["v2.8.0-rc.1",24],["v2.9.0-rc.1",24],["v2.10.0-rc.1",24],
  ["v2.11.0-rc.1",24],["v2.11.0-rc.2",24],["v2.12.0-rc.1",24],["v2.12.0",24],
  ["v2.12.1",24],["v2.13.0-rc.1",26],["v2.13.0-rc.2",26],
  ["v2.14.0-rc.1",27],["v2.15.0-rc.1",28],["v2.16.0-rc.1",29],
]);
const tags=[...supported.keys()];
export const releaseMatrix=Object.freeze(tags.slice(tags.indexOf("v2.12.1")));
export const targetSchema=34;
export const approvalsSchema=30;
export const project="570e0000-0000-4000-8000-000000000002";
const dates={from:"2028-02-29",to:"2028-03-01"};
const volume="/metrics/volume/values?"+new URLSearchParams(dates);
const service="review-reader";
const withdrawn="withdrawn-reader";
const members=async api=>(await api("/members")).sort((a,b)=>a.userId.localeCompare(b.userId));
const workspace=(name)=>"/workspace/"+name+"/"+randomUUID();

export function profileFor(tag){
  const retention=["v3.4.0","v3.5.0-rc.1"].includes(tag);
  const monthly=["v3.6.0-rc.1","v3.7.0-rc.1","v3.8.0-rc.1","v4.0.0-rc.1","v4.0.0-rc.2"].includes(tag);
  const receipts=["v4.0.0-rc.3","v4.0.0-rc.4","v4.0.0-rc.5","v4.0.0-rc.6"].includes(tag);
  const ownership=["v4.0.0-rc.7","v4.0.0-rc.8"].includes(tag);
  const visual=ownership||receipts||monthly||retention||["v3.1.0-rc.1","v3.1.0","v3.2.0","v3.3.0"].includes(tag);
  const schema=ownership?34:receipts?33:monthly?32:retention?31:visual||["v3.0.0","v3.0.1"].includes(tag)?approvalsSchema:supported.get(tag);
  assert.ok(schema,"Choose a supported predecessor tag");
  return {tag,schema,visual,modern:schema>=approvalsSchema||releaseMatrix.includes(tag),alerts:schema>=26,views:schema>=27,
    editions:schema>=28,schedules:schema>=29};
}

export function verifyLedger(sql,expected){
  const ledger=sql("select version from schema_history order by version");
  const actual=ledger.split(/\r?\n/).map(Number);
  assert.deepEqual(actual,Array.from({length:expected},(_,i)=>i+1),"Incomplete migration chain");
  return actual;
}

async function visitor(env,version,address,suffix,status){
  const url=env.ASPNETCORE_URLS+"/public/"+version+"/projects/"+address+suffix;
  const response=await fetch(url,{headers:{connection:"close"},redirect:"error"});
  assert.equal(response.status,status,version+" public "+suffix);
  if(response.ok)return response.json();
  await response.body?.cancel();
}

export async function verifyReading(api,subject="owner"){
  const reading=await api(volume,{subject});
  assert.equal(reading.points[0].exactValue,"32");
}

async function stage(api,source){
  const target={target:source.id,schema:source.version};
  const packet={...target,rows:[{observedAt:"2029-01-03T08:00:00Z",store:"north",
    region:"Coast",count:7,revenue:1}]};
  const preview=await api(workspace("inspect"),{body:packet});
  const manifest={...target,stamp:preview.stamp,count:1,file:randomUUID(),chunks:[preview.chunk]};
  const {id:job}=await api(workspace("begin-file"),{body:manifest});
  assert.equal((await api(workspace("stage"),{body:{...packet,job}})).loaded,1);
  return job;
}

// Use operations supported by the actual predecessor. IDs come from that installation.
export async function seedModern(env,api,profile,source,board){
  const page=board.design.pages[0];
  const widget=page.sections[0].widgets[0];
  const field=widget.filterField;
  assert.ok(field);
  const scope={dashboard:board.id,page:page.id,publication:board.revision};
  const fixture={...scope,widget:widget.id,source,design:board.design,scheduled:profile.schedules,
    members:await members(api)};
  assert.deepEqual(fixture.members.map(member=>member.role).sort(),["admin","viewer","viewer"]);
  const grantViewer=subject=>api("/integrations",{status:201,body:{subject,profile:"viewer",
    datasets:[source.id],expires:new Date(Date.now()+3600000).toISOString()}});
  const former=await grantViewer(withdrawn);
  await verifyReading(api,withdrawn);
  await api("/integrations/"+former.id+"/revoke",{body:{},revision:former.revision});
  fixture.revoked=former.id;
  fixture.grant=(await grantViewer(service)).id;
  await verifyReading(api,service);
  if(profile.alerts){
    const rule={kind:"above",threshold:100,enabled:true,severity:"warning",
      windowDays:1,consecutive:1,recovery:1};
    fixture.watch=await api("/alerts/volume/1/rule",{method:"PUT",revision:1,body:rule});
  }
  if(profile.views){
    const selection={...dates,period:"fixed",filters:[{field,values:["north"]}]};
    fixture.personal=await api("/views",{status:201,subject:"reader",
      body:{...scope,team:false,default:true,name:"North only",selection}});
    fixture.team=await api("/views",{status:201,
      body:{...scope,team:true,default:false,name:"Team selection",selection}});
  }
  if(profile.editions){
    const id=randomUUID();
    const range=new URLSearchParams({...scope,...dates,["filter."+field]:"north"});
    const status=profile.schema>=approvalsSchema?201:200;
    const draft=await api("/editions/"+id+"?"+range,{body:{},status});
    assert.equal(draft.status,"draft");
    const approved=await api("/editions/"+id+"/publish",{body:{reason:"Verified delivery"},
      revision:draft.revision});
    assert.equal(approved.status,"published");
    fixture.edition=id;
    fixture.presentations=approved.readings.map(row=>row.presentation??null);
    if(profile.visual){
      assert.ok(fixture.presentations.every(item=>item?.type&&item.sectionName));
      assert.equal(fixture.presentations[0].type,widget.type);
    }else assert.ok(fixture.presentations.every(item=>item===null));
    // Keep a linked replacement without altering the independent live-data control.
    const correction=randomUUID();
    const next=await api("/editions/"+correction+"?"+range+"&previous="+id,{body:{},status});
    assert.equal(next.previous,id);
    await api("/editions/"+correction+"/publish",{body:{reason:"Confirmed scope"},revision:next.revision});
    fixture.correction=correction;
  }
  if(profile.schedules){
    await api("/reviews/notifications?enabled=true",{subject:"reader",body:{}});
    const pins=profile.schema>=approvalsSchema?{viewRevision:fixture.team.revision,publication:fixture.publication}:{};
    const result=await api("/reviews/"+fixture.team.id,{method:"PUT",revision:1,
      body:{frequency:"monthly",enabled:true,...pins}});
    assert.equal(result.cadence.enabled,true);
  }
  const current=await api("");
  if(profile.schema>=approvalsSchema){
    const pin={dashboard:board.id,revision:board.revision};
    const approved=await api("/public-approvals",{method:"PUT",revision:current.revision,
      body:{publications:[pin]}});
    fixture.address=approved.publicAddress;
    fixture.revision=approved.revision;
    fixture.job=await stage(api,source);
    return fixture;
  }
  const shared=await api("/anonymous-viewer",{method:"PUT",revision:current.revision,
    body:{enabled:true}});
  assert.ok(shared.publicAddress);
  fixture.address=shared.publicAddress;
  fixture.revision=shared.revision;
  const legacy=await visitor(env,"v1",fixture.address,"/dashboards",200);
  assert.deepEqual(legacy.map(item=>item.id),[board.id]);
  // The pending job records the audience revision that migration 030 must retire.
  fixture.job=await stage(api,source);
  return fixture;
}

export async function verifyModern(api,fixture,restored=false){
  assert.deepEqual(await members(api),fixture.members);
  const grants=await api("/integrations");
  const retired=grants.find(item=>item.id===fixture.revoked);
  assert.equal(retired.revoked,true);
  await api(volume,{subject:withdrawn,status:404});
  const grant=grants.find(item=>item.id===fixture.grant);
  assert.equal(grant.revoked,restored);
  assert.deepEqual(grant.datasets,[fixture.source.id]);
  if(restored)await api(volume,{subject:service,status:404});
  else await verifyReading(api,service);
  if(fixture.watch){
    const watch=(await api("/alerts")).find(w=>w.key==="volume"&&w.version===1);
    assert.deepEqual(watch.rule,fixture.watch.rule);
  }
  if(fixture.team){
    for(const view of [fixture.personal,fixture.team]){
      const actual=await api("/views/"+view.id,{subject:"reader"});
      assert.deepEqual(actual.selection,view.selection);
      assert.equal(actual.default,view.default);
      assert.equal(actual.team,view.team);
      assert.equal(actual.revision,view.revision);
      assert.equal(actual.publication,fixture.publication);
    }
    await api("/views/"+fixture.personal.id,{status:404});
  }
  if(fixture.edition){
    const path="/editions/"+fixture.edition;
    const edition=await api(path);
    assert.equal(edition.status,restored?"draft":"published");
    assert.equal(edition.publication,fixture.publication);
    assert.equal(edition.readings[0].data.points[0].exactValue,"20");
    assert.deepEqual(edition.readings.map(row=>row.presentation??null),fixture.presentations);
    await api(path,{subject:"reader",status:restored?404:200});
    const correction="/editions/"+fixture.correction;
    const replacement=await api(correction);
    assert.equal(replacement.status,edition.status);
    assert.equal(replacement.previous,fixture.edition);
    assert.deepEqual(replacement.readings.map(row=>row.presentation??null),fixture.presentations);
    assert.equal(replacement.publication,fixture.publication);
    assert.equal(replacement.readings[0].data.points[0].exactValue,"20");
    await api(correction,{subject:"reader",status:restored?404:200});
  }
  if(fixture.scheduled){
    const schedule=(await api("/reviews")).find(item=>item.view===fixture.team.id);
    assert.equal(schedule.cadence.enabled,!restored);
    assert.equal(schedule.viewRevision,fixture.team.revision);
    assert.equal((await api("/reviews/notifications",{subject:"reader"})).subscribed,!restored);
  }
}

export async function verifyRetirement(env,api,fixture){
  const current=await api("");
  assert.equal(current.revision,fixture.revision+1);
  assert.equal(current.anonymousViewer,false);
  assert.deepEqual((await api("/public-approvals")).publications,[]);
  for(const path of ["","/dashboards",volume]){
    await visitor(env,"v1",fixture.address,path,410);
    await visitor(env,"v2",fixture.address,path,404);
  }
  const pin={dashboard:fixture.dashboard,revision:fixture.publication};
  const path="/public-approvals";
  const request={revision:current.revision,body:{publications:[pin]}};
  await api(path+"/preview",request);
  assert.deepEqual((await api(path)).publications,[]);
  const approved=await api(path,{...request,method:"PUT"});
  assert.ok(approved.publicAddress&&approved.publicAddress!==fixture.address);
  const read=suffix=>visitor(env,"v2",approved.publicAddress,suffix,200);
  assert.deepEqual((await read("/dashboards")).map(b=>b.id),[fixture.dashboard]);
  const data=await read("/dashboards/"+fixture.dashboard+"/widgets/"+fixture.widget+
    "/data?"+new URLSearchParams({...dates,publication:fixture.publication}));
  assert.equal(data.points[0].exactValue,"32");
  await visitor(env,"v2",approved.publicAddress,volume,404);
  await visitor(env,"v2",fixture.address,"",404);
  await api(path,{method:"PUT",revision:approved.revision,body:{publications:[]}});
  await visitor(env,"v2",approved.publicAddress,"",404);
}

export async function verifyPreserved(env,api,fixture,sql){
  assert.equal((await api("")).revision,fixture.revision);
  const boards=await visitor(env,"v2",fixture.address,"/dashboards",200);
  assert.deepEqual(boards.map(b=>b.id),[fixture.dashboard]);
  await visitor(env,"v1",fixture.address,"/dashboards",410);
  await visitor(env,"v2",fixture.address,volume,404);
  assert.equal(sql("select stage from project_jobs where id='"+fixture.job+"'"),"ready");
  const receipt=await api(workspace("apply-file"),{body:{job:fixture.job}});
  assert.equal(receipt.inserted,1);
}

export async function verifyPending(api,fixture,sql,restored=false){
  const state=()=>sql("select stage from project_jobs where id='"+fixture.job+"'");
  assert.equal(state(),restored?"cancelled":"ready");
  await api(workspace("apply-file"),{body:{job:fixture.job},status:412});
  const staged="select count(*) from staged_observations where job_id='"+fixture.job+"'";
  assert.equal(sql(staged),"1");
  const additions="select count(*) from observations where dataset_id='"+fixture.source.id+
    "' and observed_at='2029-01-03T08:00:00Z'";
  assert.equal(sql(additions),"0");
  if(restored)return;
  await api(workspace("cancel-upload"),{body:{job:fixture.job}});
  assert.equal(state(),"cancelled");
  assert.equal(sql(staged),"0");
  const job=await stage(api,fixture.source);
  const path=workspace("apply-file");
  const receipt=await api(path,{body:{job}});
  assert.equal(receipt.inserted,1);
  assert.deepEqual(await api(path,{body:{job}}),receipt);
  assert.equal(sql(additions),"1");
}
