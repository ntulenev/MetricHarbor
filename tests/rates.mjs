import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";

export async function rateChecks(api,p){
  const schema=await api(p+"/datasets",{
    name:"Delivery windows",key:"windows",timeZone:"Europe/Oslo",grain:"instant",
    fields:[
      {name:"Route",key:"route",type:"text",required:true,keyPart:true},
      {name:"On time",key:"within",type:"number",required:false,keyPart:false},
      {name:"Total",key:"total",type:"number",required:false,keyPart:false}
    ]
  },201);
  const dataset=p+"/datasets/"+schema.id;
  const entry=(observedAt,route,within,total)=>({observedAt,route,within,total});
  const rows=[
    entry("2028-03-24T23:00:00Z","east",93,100),
    entry("2028-03-25T23:00:00Z","east",1,2),
    entry("2028-03-26T21:59:59Z","west",8,8),
    entry("2028-03-26T20:00:00Z","missing",null,5),
    entry("2028-03-26T19:00:00Z","missing",4,null),
    entry("2028-03-26T22:00:00Z","east",2,0),
    entry("2028-03-27T22:00:00Z","east",0,5)
  ];
  const send=rows=>api(dataset+"/imports",{batchId:randomUUID(),schemaVersion:1,mode:"upsert",rows});
  await send(rows);
  const definition={key:"on_time",name:"On time",datasetId:schema.id,owner:"Editor",description:"",
    valueField:"within",denominatorField:"total",aggregation:"ratioOfSums",unit:"%",precision:1,
    dimensions:["route"],goal:{direction:"atLeast",target:"95"}};
  for(const change of [{unit:"orders"},{aggregation:"sum"},{denominatorField:"route"},
    {denominatorField:"within"},{denominatorField:null}])
    await api(p+"/metrics",{...definition,...change},422);
  const metric=await api(p+"/metrics",definition,201);
  const path=p+"/metrics/on_time/values?from=2028-03-26&to=2028-03-27";
  const current=await api(path);
  assert.equal(current.points[0].exactValue,"90");
  assert.deepEqual(current.points[0].rate,{numerator:"9",denominator:"10",excluded:2});
  assert.equal(current.goalMet,false);
  assert.equal((await api(path+"&filter.route=east")).points[0].value,50);
  const groups=(await api(path+"&groupBy=route")).points;
  assert.equal(groups.find(x=>x.group==="west").value,100);
  assert.equal(groups.find(x=>x.group==="missing").value,null);
  const daily=await api(path.replace("03-27","03-29")+"&interval=day");
  assert.deepEqual(daily.points.map(x=>x.value),[90,null,0]);
  const board=await api(p+"/dashboards",{name:"Delivery"},201);
  const base=p+"/dashboards/"+board.id;
  const widget={id:randomUUID(),metricId:metric.id,metricVersion:1,title:"On time",
    type:"kpi",interval:"total",layout:{x:0,y:0,width:6,height:4},comparePrevious:true,showGoal:true};
  const plain=await api(p+"/metrics",{...definition,key:"total_routes",valueField:"total",
    denominatorField:null,aggregation:"sum",unit:"deliveries",goal:null},201);
  const second={...widget,id:randomUUID(),metricId:plain.id,comparePrevious:false,showGoal:false,
    layout:{...widget.layout,x:6}};
  const page={id:randomUUID(),name:"Now",sections:[{id:randomUUID(),name:"Routes",widgets:[widget,second]}]};
  await api(base+"/draft",{name:"Delivery",pages:[page],from:"2028-03-26",to:"2028-03-27"},200,"PUT",1);
  const preview=base+"/pages/"+page.id+"/preview?from=2028-03-26&to=2028-03-27";
  const read=()=>api(preview,{name:"Delivery",pages:[page]},200,"POST",2);
  const both=await read();
  assert.equal(both[second.id].points[0].value,15);
  assert.equal(both[second.id].previous??null,null);
  assert.equal(both[widget.id].previous.change,"-3");
  assert.equal(both[widget.id].previous.percentagePoints,true);
  await send([{...rows[0],within:91},{...rows[1],within:2}]);
  const fresh=(await read())[widget.id];
  assert.equal(fresh.points[0].value,100);
  assert.equal(fresh.previous.change,"9");
  assert.equal(fresh.goalMet,true);
  console.log("Paired percentages, DST boundaries, mixed pages and correction invalidation passed");
}
