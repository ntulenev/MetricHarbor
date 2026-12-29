import {randomUUID} from "node:crypto";
import assert from "node:assert/strict";

// The caller supplies the disposable test issuer and portal created by isolated().
export async function goalsDemo(origin,token){
  const authorization="Bearer "+await token("owner");
  const api=async(path,body,revision,method=body?"POST":"GET")=>{
    const response=await fetch(origin+"/api/v1"+path,{method,headers:{authorization,
      "content-type":"application/json",...(revision?{"if-match":String(revision)}:{})},
      body:JSON.stringify(body)});
    const result=await response.json();
    assert.ok(response.ok,path+" "+response.status+" "+result.code);
    return result;
  };
  const admin=(await api("/me")).account.id;
  const project=await api("/projects",{admin,slug:"distribution",name:"Distribution"});
  const base="/projects/"+project.id;
  const dataset=await api(base+"/datasets",{key:"routes",name:"Delivery routes",timeZone:"UTC",grain:"instant",
    fields:[{key:"route",name:"Route",type:"text",required:true,keyPart:true},
      ...["within","total","hours"].map(key=>({key,name:key,type:"number",required:true,keyPart:false}))]});
  const rows=[];
  const rates=[[90,85,91,88,94,93,89],[93,92,96,90,81,88,90]];
  for(let i=0;i<14;i++){
    for(const [index,route] of ["North","South"].entries()){
      const current=i>=7, total=current?200:100;
      const rate=current?rates[index][i-7]:93;
      rows.push({observedAt:"2028-02-"+(16+i)+"T09:00:00Z",route,
        within:rate*total/100,total,hours:current?3.2+index:4.5});
    }
  }
  await api(base+"/datasets/"+dataset.id+"/imports",{batchId:randomUUID(),schemaVersion:1,mode:"upsert",rows});
  const metric=(key,name,valueField,aggregation,unit,precision,direction,target,denominatorField=null)=>
    api(base+"/metrics",{key,name,valueField,aggregation,unit,precision,denominatorField,
      datasetId:dataset.id,owner:"Dispatch",description:"Synthetic route readings",dimensions:["route"],
      goal:{direction,target}});
  const rate=await metric("on_time","On time","within","ratioOfSums","%",0,"atLeast","95","total");
  const time=await metric("duration","Mean journey","hours","avg","hours",1,"atMost","4");
  const volume=await metric("volume","Deliveries","total","sum","parcels",0,"atLeast","2500");
  const widget=(m,x,y,width,height,type="kpi",title=m.name)=>({
    id:randomUUID(),type,title,metricId:m.id,metricVersion:m.version,layout:{x,y,width,height},
    interval:type==="line"?"day":"total",groupBy:type==="kpi"?null:"route",
    showGoal:true,comparePrevious:type==="kpi"
  });
  const widgets=[widget(rate,0,0,4,4),widget(time,4,0,4,4),widget(volume,8,0,4,4),
    widget(rate,0,4,7,6,"line","On time by route"),widget(time,7,4,5,6,"bar","Mean journey by route")];
  const board=await api(base+"/dashboards",{name:"Delivery targets"});
  const path=base+"/dashboards/"+board.id;
  const page={id:randomUUID(),name:"Delivery",sections:[{id:randomUUID(),name:"Weekly results",widgets}]};
  const draft=await api(path+"/draft",{name:"Delivery targets",pages:[page],start:page.id,
    from:"2028-02-23",to:"2028-03-01"},board.revision,"PUT");
  await api(path+"/publish",{},draft.revision);
  async function check(id){
    const root="/projects/"+id+"/dashboards";
    const [live]=await api(root);
    const first=live.design.pages[0];
    const query="?from=2028-02-23&to=2028-03-01&publication="+live.revision;
    const series=await api(root+"/"+live.id+"/pages/"+first.id+"/series"+query);
    const [onTime,duration,count,line,bar]=first.sections[0].widgets.map(w=>series[w.id]);
    assert.equal(onTime.points[0].value,90);
    assert.equal(onTime.points[0].rate.denominator,"2800");
    assert.equal(onTime.previous.change,"-3");
    assert.equal(onTime.goalMet,false);
    assert.equal(duration.goalMet,true);
    assert.equal(count.goalMet,true);
    assert.equal(line.goal.target,"95");
    assert.equal(bar.goal.direction,"atMost");
  }
  await check(project.id);
  return {check,project:project.id,link:origin+"/#"+project.id+"/overview/"+board.id};
}
