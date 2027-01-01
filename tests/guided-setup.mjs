import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {csvSample,suggestSchema,deliveryHints} from "../client/csv-sample.js";
import {parseCsv,planDelivery,identity} from "../client/csv.js";
import {setupProgress} from "../client/setup-progress.js";
import {draftQuery,draftReading,samplePeriod} from "../client/metric-draft.js";
import {starterPlan} from "../client/starter-design.js";
import {seriesPath} from "../client/page-query.js";

// Run inside the standard disposable quality fixture. Each operation uses the actual role.
export async function guidedSetup({send,user,editor,reader}){
  const project=await send("","POST",{admin:user("owner"),slug:"daily-shipments",name:"Daily shipments"},201);
  const base="/"+project.id;
  const grant=(subject,role,revision)=>send(base+"/members/"+user(subject),"PUT",{role},200,revision);
  const member=await grant("editor","editor",project.revision);
  await grant("reader","viewer",member.revision);
  const view=(path,status=200)=>send(base+path,"GET",undefined,status,null,reader);
  const edit=(path,body,status=200,revision)=>send(base+path,body?"POST":"GET",body,status,revision,editor);
  const post=(action,body,key=randomUUID())=>edit("/workspace/"+action+"/"+key,body);
  async function progress(){
    const health=await edit("/workspace/health");
    const metrics=await edit("/metrics?limit=1");
    const drafts=await edit("/dashboards?draft=true&limit=1");
    const names=await edit("/dashboards/names?limit=1");
    return setupProgress({admin:false,datasets:health.datasets,metric:metrics.length>0,
      draft:drafts[0]?.id,published:names.length>0});
  }
  assert.equal((await progress()).completed,0);
  await view("/workspace/health",403);
  const csv=["Expected,Day,Depot ID,Shipments","2028-03-01,2028-02-29,001,12",
    "2028-03-02,2028-02-29,002,8","2028-03-03,2028-02-29,003,"].join("\n");
  const suggestion=suggestSchema(await csvSample(new Blob([csv]),","),1);
  const schema={name:"Dispatches",key:"dispatches",timeZone:"UTC",grain:"day",
    fields:suggestion.fields.map(({key,name,type,required,keyPart})=>({key,name,type,required,keyPart}))};
  await edit("/datasets",schema,403);
  const dataset=await send(base+"/datasets","POST",schema,201);
  assert.equal((await progress()).next.path,"deliveries/"+dataset.id);
  const file=parseCsv(csv,",");
  const hints=deliveryHints(file,dataset.fields);
  assert.ok(hints.blankTyped);
  const mapping={time:String(hints.time.index),format:hints.time.format,decimal:".",nullText:"NULL",blankTyped:"missing"};
  for(const field of dataset.fields)mapping["col-"+field.id]=hints.columns.get(field.key);
  const mapped=await planDelivery(file,dataset,mapping,new AbortController().signal,()=>{});
  assert.deepEqual(mapped.errors,[]);
  const rows=mapped.batch(0,mapped.count);
  const target={target:dataset.id,schema:dataset.version};
  const packet={...target,rows};
  const invalid=await post("inspect",{...packet,collect:true,rows:[rows[0],{...rows[1],depot_id:null}]});
  assert.equal(invalid.errors[0].row,2);
  assert.equal((await progress()).completed,1);
  const preview=await post("inspect",{...packet,collect:true});
  assert.equal(preview.inserted,3);
  const chunks=[preview.chunk];
  const job=await post("begin-file",{...target,source:null,backup:null,stamp:preview.stamp,
    count:mapped.count,file:await identity(JSON.stringify([target,"",chunks])),chunks});
  await post("stage",{...packet,job:job.id},await identity(job.id+"/0"));
  assert.equal((await progress()).completed,1);
  const applyKey=await identity(job.id+"/apply");
  const apply=()=>post("apply-file",{job:job.id},applyKey);
  assert.deepEqual(await apply(),await apply());
  assert.equal((await progress()).next.path,"metrics/new/guided");

  const source=(await edit("/workspace/health")).datasets[0];
  const period=samplePeriod(source.last,dataset.timeZone);
  const calculation={key:"volume",name:"Shipments",datasetId:dataset.id,unit:"shipments",precision:0,
    owner:"Editor",description:"Shipments by depot",aggregation:"sum",valueField:"shipments",dimensions:["depot_id"]};
  const query=draftQuery({...period,breakdown:"depot_id"},calculation.dimensions);
  const reading=await edit(query,calculation);
  assert.equal(draftReading(reading,"sum",true).caption,"20 shipments");
  assert.equal((await progress()).completed,2);
  const metric=await edit("/metrics",calculation,201);
  assert.equal((await progress()).next.path,"overview/setup/starter");
  const dimension=metric.schema.fields.find(f=>f.key==="depot_id").id;
  const plan=starterPlan(metric,{name:"Dispatch summary",dimension,...period},randomUUID());
  const review=await edit("/dashboards/templates/preview",plan);
  const {dashboard}=await edit("/dashboards/templates/apply",plan,200,review.audienceRevision);
  assert.equal((await progress()).next.path,"design/"+dashboard.id);
  assert.deepEqual(await view("/dashboards"),[]);
  await view("/dashboards?draft=true",403);
  const path="/dashboards/"+dashboard.id;
  const published=await edit(path+"/publish?audienceRevision="+review.audienceRevision,{},200,dashboard.revision);
  assert.equal((await progress()).completed,5);
  const [overview,details]=(await view(path)).design.pages;
  const [kpi,trend,bar]=overview.sections[0].widgets;
  const [table]=details.sections[0].widgets;
  assert.equal(bar.detail.page,details.id);
  const page=(id,group)=>view(seriesPath(path,id,{...period,["filter."+dimension]:group},published.revision,3,0));
  const result=await page(overview.id,"001");
  assert.equal(result[kpi.id].points[0].value,12);
  assert.equal(result[trend.id].points.find(p=>p.date==="2028-02-29").value,12);
  assert.equal(result[bar.id].points.find(p=>p.group==="002").value,8);
  const detail=await page(bar.detail.page,"002");
  assert.equal(detail[table.id].points.find(p=>p.group==="002"&&p.date==="2028-02-29").value,8);
  assert.ok(detail[table.id].points.every(p=>p.group!=="001"));
  await edit("/datasets/"+dataset.id+"/imports",{batchId:randomUUID(),schemaVersion:dataset.version,
    mode:"upsert",rows:[{...rows[0],shipments:13}]});
  assert.equal((await page(overview.id,"001"))[kpi.id].points[0].value,13);
  assert.deepEqual((await page(details.id,"002"))[table.id].points,detail[table.id].points);
  console.log("CSV handoff, replay, scoped publication, detail navigation and isolated correction passed");
}
