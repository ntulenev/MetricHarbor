import assert from "node:assert/strict";
import {generatedDashboard} from "./generated-client.mjs";
import {responseReader} from "./response-reader.mjs";
import {randomUUID} from "node:crypto";

export async function publicAccess({send,base,origin,reader,editor,viewer,writer,monitor}){
  const revision=(await send(base)).revision;
  const path=base+"/public-approvals";
  const boards=await send(base+"/dashboards");
  const sales=boards.find(b=>b.design.name==="Sales overview");
  const other=boards.find(b=>b.id!==sales.id);
  assert.ok(other);
  const pin={dashboard:sales.id,revision:sales.revision};
  const request={publications:[pin]};
  const put=(input,status,expected,who)=>send(path,"PUT",input,status,expected,who);
  await send(base+"/anonymous-viewer","PUT",{enabled:true},410,revision);
  for(const who of [reader,editor,monitor,viewer,writer]){
    await send(path,"GET",undefined,403,null,who);
    await put(request,403,revision,who);
  }
  await put(request,428);
  await put({publications:[pin,pin]},400,revision);
  await put({publications:[{...pin,dashboard:randomUUID()}]},404,revision);
  await put({publications:[{...pin,revision:pin.revision+1}]},412,revision);
  const preview=await send(path+"/preview","POST",request,200,revision);
  assert.equal(preview.preview.length,1);
  assert.deepEqual((await send(path)).publications,[]);
  const dates="?from=2028-02-29&to=2028-03-01";
  const approved=sales.design.pages[0].sections[0].widgets.find(w=>w.filterField);
  const review=path+"/"+sales.id+"/widgets/"+approved.id+"/choices/"+approved.filterField+dates+"&publication=";
  for(const who of [reader,editor,monitor,viewer,writer])
    await send(review+sales.revision,"GET",undefined,403,null,who);
  await send(review+(sales.revision+1),"GET",undefined,412);
  const expected=await send(review+sales.revision);
  const spec=await (await fetch(origin+"/openapi/v1.json")).json();
  const project="/api/v1/projects/{projectId}";
  const visitorProject="/public/v2/projects/{projectId}";
  const validate=(route,body,method)=>responseReader(spec,route,method)(JSON.stringify(body));
  validate(project+"/dashboards",boards);
  const published=base+"/dashboards/"+sales.id;
  await generatedDashboard(spec,send,base.slice(1),sales.id);
  validate(project+"/dashboards/{id}/draft",await send(published+"/draft"));
  validate(project+"/public-approvals/preview",preview,"post");
  const catalog=path+"/"+sales.id+"/metrics?publication=";
  for(const who of [reader,editor,monitor,viewer,writer])
    await send(catalog+sales.revision,"GET",undefined,403,null,who);
  await send(catalog+(sales.revision+1),"GET",undefined,412);
  const projected=await send(catalog+sales.revision);
  validate(project+"/public-approvals/{id}/metrics",projected);
  const read=responseReader(spec,"/api/v1/projects/{projectId}/public-approvals/{id}/widgets/{widget}/choices/{field}");
  assert.deepEqual(read(JSON.stringify(expected)),expected);
  assert.throws(()=>read(JSON.stringify({resource:origin,authorization_servers:[origin]})));
  assert.ok(expected.name && expected.values.includes("north"));
  assert.deepEqual((await send(path)).publications,[]);
  const shared=await put(request,200,revision);
  await put(request,412,revision);
  assert.deepEqual((await send(path)).publications,[pin]);
  const visitor=origin+"/public/v2/projects/"+shared.publicAddress;
  assert.equal((await fetch(visitor.replace("/v2/","/v1/"))).status,410);
  const pages=await fetch(visitor+"/dashboards");
  assert.equal(pages.headers.get("cache-control"),"no-store");
  const visible=await pages.json();
  validate(visitorProject+"/dashboards",visible);
  assert.deepEqual(visible.map(b=>b.id),[sales.id]);
  assert.equal(visible[0].projectId,shared.publicAddress);
  assert.deepEqual(visible[0].design,preview.preview[0].design);
  const root="/dashboards/"+other.id;
  const page=other.design.pages[0],widget=page.sections[0].widgets[0];
  const hidden=root+"/widgets/"+widget.id;
  for(const resource of ["/quality/rules","/quality/issues","/quality/events","/alerts","/metrics",
    "/views","/reviews/inbox","/editions","/sharing-inventory","/reviews/notifications",
    "/metric-discovery","/metrics/volume/values"+dates,"/metrics?dashboard="+other.id,root,
    hidden+"/data"+dates,hidden+"/choices/"+randomUUID()+dates+"&publication=1",
    root+"/pages/"+page.id+"/series"+dates+"&publication=1"]){
    assert.equal((await fetch(visitor+resource)).status,404,resource);
  }
  const metrics=await (await fetch(visitor+"/metrics?dashboard="+sales.id)).json();
  assert.deepEqual(metrics,projected);
  validate(visitorProject+"/metrics",metrics);
  assert.ok(metrics.every(m=>!m.owner&&m.key!=="signals"));
  const average=sales.design.pages[0].sections[0].widgets.find(w=>w.title==="Average per observation");
  const metadata=metrics.find(m=>m.id===average.metricId);
  assert.deepEqual(metadata.dimensions,["store"]);
  assert.deepEqual(metadata.schema.fields.map(f=>f.id),[average.filterField]);
  assert.deepEqual(metadata.schema.fields[0].allowed,[]);
  const source=visitor+"/dashboards/"+sales.id+"/widgets/"+approved.id;
  const choices=field=>source+"/choices/"+field+dates+"&publication="+sales.revision;
  const values=await (await fetch(choices(approved.filterField))).json();
  assert.deepEqual(values,expected.values);
  assert.equal((await fetch(choices(randomUUID()))).status,404);
  const rotated=await put({...request,rotate:true},200,shared.revision);
  assert.notEqual(rotated.publicAddress,shared.publicAddress);
  assert.equal((await fetch(source+"/data"+dates)).status,404);
  const next=visitor.replace(shared.publicAddress,rotated.publicAddress);
  assert.equal((await fetch(next)).status,200);
  const disabled=await put({publications:[]},200,rotated.revision);
  assert.equal(disabled.publicAddress,null);
  assert.equal((await fetch(next)).status,404);
  assert.equal((await send(base+root,"GET",undefined,200,null,reader)).id,other.id);
  console.log("Public approvals, isolated widget reads, choices, rotation and withdrawal passed");
}
