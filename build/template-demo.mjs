import {randomUUID as uid} from "node:crypto";
import assert from "node:assert/strict";

// Populate two existing synthetic projects in the disposable SQL demonstration.
export async function templateDemo(origin,token){
  const access=await token("owner");
  const api=async(path,body,revision,method=body?"POST":"GET",status=200,credential=access)=>{
    const response=await fetch(origin+"/api/v1/projects"+path,{method,headers:{
      authorization:"Bearer "+credential,"content-type":"application/json",
      ...(revision?{"if-match":String(revision)}:{})
    },body:JSON.stringify(body)});
    const result=await response.json();
    assert.equal(response.status,status,path+" "+response.status+" "+result.code);
    return result;
  };
  const projects=await api("");
  const source=projects.find(p=>p.slug==="engineering");
  const destination=projects.find(p=>p.slug==="online-store");
  const start="/"+source.id;
  const base="/"+destination.id;
  const sourceMetric=await api(start+"/metrics/volume");
  const target=await api(base+"/datasets",{key:"deploys",name:"Deployment history",grain:"instant",timeZone:"UTC",
    fields:[{key:"squad",name:"Squad",type:"text",required:true,keyPart:true},
      {key:"component",name:"Component",type:"text",required:true,keyPart:true},
      {key:"quantity",name:"Quantity",type:"number",required:true,keyPart:false}]},null,"POST",201);
  const rows=[];
  for(let i=0;i<14;i++){
    for(const [j,component] of ["Checkout","Search","Delivery"].entries()){
      rows.push({observedAt:"2028-02-"+(16+i)+"T09:00:00Z",squad:j===2?"West":"East",component,quantity:8+(i*3+j*5)%9});
    }
  }
  await api(base+"/datasets/"+target.id+"/imports",{batchId:uid(),schemaVersion:1,mode:"upsert",rows});
  const local=await api(base+"/metrics",{key:"deployments",name:"Deployments",category:"Delivery",
    datasetId:target.id,aggregation:"sum",valueField:"quantity",dimensions:["squad","component"],
    unit:"releases",owner:"Release editors",precision:0,freshnessHours:24,description:"Local release counts"},null,"POST",201);
  const team=sourceMetric.schema.fields.find(f=>f.key==="team").id;
  const board=await api(start+"/dashboards",{name:"Stability template"},null,"POST",201);
  const path=start+"/dashboards/"+board.id;
  const widget=(title,type,x,y,width,height,interval,groupBy)=>({title,interval,groupBy,type,id:uid(),
    layout:{x,y,width,height},metricId:sourceMetric.id,metricVersion:1,filterField:team});
  const total={...widget("Releases","kpi",0,0,12,3,"total",null),localField:team,localValue:"Platform"};
  const chart=widget("Daily releases by team","line",0,3,12,6,"day","team");
  const table={...widget("Service ranking","table",0,0,12,7,"total","service"),
    ranking:{sort:"valueDesc",limit:5,highlight:true}};
  const page=(name,heading,widgets)=>({name,id:uid(),sections:[{id:uid(),name:heading,widgets}]});
  const overview=page("Overview","Release activity",[total,chart]);
  const detail=page("Breakdown","Release totals",[table]);
  const design={name:"Stability template",pages:[overview,detail],start:overview.id,from:"2028-02-23",to:"2028-03-01"};
  const first=await api(path+"/draft",design,board.revision,"PUT");
  const live=await api(path+"/publish",{},first.revision);
  chart.detail={dashboard:board.id,page:detail.id};
  const changed=await api(path+"/draft",design,live.revision,"PUT");
  const published=await api(path+"/publish",{},changed.revision);
  const exportPath=path+"/template?publication="+published.revision;
  const template=await api(exportPath);
  const fields=template.metrics[0].fields.map(f=>target.fields.find(t=>t.key===(f.key==="team"?"squad":"component")).id);
  const plan={name:"Release stability",template,bindings:[{id:local.id,version:local.version,fields}],
    widgets:[{localValue:"East"},{},{}]};
  const file={name:"stability.template.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(template))};
  return {api,source,destination,path,exportPath,sourceMetric,local,base,template,plan,board,file,
    expected:rows.filter(r=>r.squad==="East"&&r.observedAt>="2028-02-23").reduce((n,r)=>n+r.quantity,0)};
}

export async function mapLocal(page){
  const metric=page.getByLabel("Destination metric 1");
  const option=await metric.locator("option").filter({hasText:"Deployments"}).getAttribute("value");
  await metric.selectOption(option);
  for(const [from,to] of [["Team","Squad"],["Service","Component"]]){
    const select=page.getByLabel("Map "+from+" · 1");
    await select.selectOption(await select.locator("option").filter({hasText:to}).getAttribute("value"));
  }
  await page.getByLabel("New local value for team").fill("East");
  await page.getByLabel("New dashboard name").fill("Release stability");
}
