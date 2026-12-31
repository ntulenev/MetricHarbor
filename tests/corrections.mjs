import assert from "node:assert/strict";
import { randomUUID as uid } from "node:crypto";
import { invoke } from "./invoke.mjs";

export async function correctionChecks({api, origin, project, token, sql}) {
  const p = "/projects/" + project.id;
  const source = {key:"checks", name:"Checks", timeZone:"UTC", grain:"instant"};
  const field = {key:"amount", name:"Amount", type:"number", required:true};
  const create = (fields, status=201, key=source.key) =>
    api(p+"/datasets", {...source,fields,key},status);
  await create([null],400);
  await create([{...field, allowed:["1","1.0"]}],422);
  await create([{...field, type:"date",allowed:["2028-02-31"]}],422);
  const choices = await create([{...field,allowed:["1.0"]}],201,"choices");
  const batch = (...rows) => ({batchId:uid(),schemaVersion:1,rows});
  const observedAt = "2028-02-29T08:00:00Z";
  await api(p+"/datasets/"+choices.id+"/imports",batch({amount:1,observedAt}));
  await api(p+"/datasets/"+uid()+"/imports",undefined,404);
  const ds = await create([
    {key:"store",name:"Store",type:"text",required:true,keyPart:true},
    {key:"region",name:"Region",type:"text",required:false},field,
  ]);
  const d = p+"/datasets/"+ds.id;
  const row = (store,amount,region) => ({store,amount,region,observedAt});
  const send = request => api(d+"/imports",request);
  const original = batch(row("one",2,null),row("two",3,""),row("three",5));
  const ack = await send(original);
  original.rows[0].observedAt="2028-02-29T08:00:00.000Z";
  assert.deepEqual(await send(original),ack);
  assert.equal((await api(d+"/imports/validate",original)).status,"valid");
  const date = {from:"2028-02-29",to:"2028-03-01"};
  const metric = {key:"checks",name:"Checks",description:"Totals",owner:"Operator",datasetId:ds.id,
    valueField:"amount",aggregation:"sum",unit:"events",precision:0,dimensions:["store","region"]};
  const m = await api(p+"/metrics",metric,201);
  const dates = new URLSearchParams(date);
  const read = (suffix="") => api(p+"/metrics/checks/values?"+dates+suffix);
  const groups = (await read("&groupBy=region")).points;
  assert.equal(groups.find(x=>x.group===null).value,7);
  assert.equal(groups.find(x=>x.group==="").value,3);
  assert.equal((await read("&filter.region=")).points[0].value,3);
  for(const suffix of ["&Filter.store=one","&filter.store=one&FILTER.store=two",
    "&filter.store=one&filter.Store=two","&%46ilter.store=one","&filter.=one"])
    await api(p+"/metrics/checks/values?"+dates+suffix,undefined,422);
  const multiple=await read("&filter.store=one&filter.store=two");
  assert.equal(multiple.points[0].value,5);
  assert.deepEqual(multiple.anyOf.store,["one","two"]);
  assert.equal((await read("&filter.store=two&filter.store=three")).points[0].value,8);
  assert.equal((await read("&filter.store=one%2Ctwo")).points.length,0);
  assert.equal((await read("&filter.store=one&filter.store=two&filter.region=")).points[0].value,3);
  const before = await read();
  const manual = await api(d+"/rows?schemaVersion=1",row("manual",7),201);
  await api(d+"/rows/"+manual.id,undefined,200,"DELETE",1);
  const after = await read();
  assert.equal(after.lastImportedAt,before.lastImportedAt);
  assert.notEqual(after.lastChangedAt,before.lastChangedAt);
  const board = await api(p+"/dashboards",{name:"Checks"},201);
  const path = p+"/dashboards/"+board.id;
  const widget = {id:uid(),type:"kpi",title:"Total",interval:"total",metricId:m.id,metricVersion:1,
    layout:{x:0,y:0,width:6,height:5},filterField:ds.fields[0].id,localField:ds.fields[0].id,localValue:"one"};
  const design = {name:"Checks",...date,pages:[{id:uid(),name:"Page",sections:[{id:uid(),name:"Group",widgets:[widget]}]}]};
  await api(path+"/draft",design,200,"PUT",1);
  await api(path+"/publish",{},200,"POST",2);
  const result = await api(path+"/widgets/"+widget.id+"/data?"+dates+"&filter.store=two");
  assert.equal(result.emptyIntersection,true);
  assert.deepEqual(result.pageFilters,{store:"two"});
  assert.deepEqual(result.localFilters,{store:"one"});
  const linked=path+"/widgets/"+widget.id+"/data?"+dates+"&filter.store=two&filter.store=";
  const overlap=await api(linked+"one");
  assert.deepEqual(overlap.pageAnyOf.store,["one","two"]);
  assert.deepEqual(overlap.filters,{store:"one"});
  assert.equal(overlap.points[0].value,2);
  assert.equal((await api(linked+"three")).emptyIntersection,true);
  const prep = await api(p+"/metrics",{...metric,key:"check_prepared",aggregation:"prepared"},201);
  Object.assign(widget,{metricId:prep.id,localField:null,localValue:null});
  await api(path+"/draft",design,200,"PUT",3);
  assert.equal((await api(path+"/publish",{},422,"POST",4)).code,"incompatible_grain");
  assert.equal((await api(path)).revision,3);
  await send(batch(...Array.from({length:10},(_,i)=>row("n"+i,999999999999999,"large")),row("last",1,"large")));
  const expected = "9999999999999991";
  assert.equal((await read("&filter.region=large")).points[0].exactValue,expected);
  const sdk = await invoke(origin,token,"owner","client","query_metric",
    {projectId:project.id,metricKey:"checks",filters:{region:"large"},...date});
  assert.equal(sdk.points[0].exactValue,expected);
  assert.throws(()=>sql("update dashboards set draft=99999 where id='"+board.id+"'"));
  const alterRevision = n => sql("update dashboard_revisions set definition=jsonb_set(definition,"+
    "'{Revision}',to_jsonb("+n+")) where dashboard_id='"+board.id+"' and revision=3");
  alterRevision(7);
  assert.equal((await api(path,undefined,500)).code,"server_error");
  alterRevision(3);
  assert.equal((await api(path)).revision,3);
  const race = batch(row("race",11));
  const attempts = await Promise.allSettled([send(race),send({...race,rows:[row("race",12)]})]);
  assert.equal(attempts.filter(x=>x.status==="fulfilled").length,1);
  assert.match(attempts.find(x=>x.status==="rejected").reason.message,/batch_conflict/);
  assert.equal(sql("select count(*) from import_batches where batch_id='"+race.batchId+"'"),"1");
}
