import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {Client} from "@modelcontextprotocol/sdk/client/index.js";
import {StreamableHTTPClientTransport} from "@modelcontextprotocol/sdk/client/streamableHttp.js";

// Run after the demo checks against the same disposable installation.
export async function statistics(origin,token,projectId,root,headers){
  async function api(path,body,status=200,method=body?"POST":"GET",version){
    const response=await fetch(root+path,{method,headers:{...headers,...(version?{"If-Match":String(version)}:{})},
      body:body?JSON.stringify(body):undefined});
    const result=await response.json();
    assert.equal(response.status,status,method+" "+path+" "+response.status+" "+result.code);
    return result;
  }
  const schema=await api("/datasets",{key:"samples",name:"Samples",grain:"instant",timeZone:"UTC",
    fields:[{key:"area",name:"Area",type:"text",keyPart:true,required:true},
      {key:"asset",name:"Asset",type:"text",keyPart:false,required:false},
      {key:"amount",name:"Amount",type:"number",keyPart:false,required:false},
      {key:"weight",name:"Weight",type:"number",keyPart:false,required:false}]},201);
  const send=rows=>api("/datasets/"+schema.id+"/imports",{batchId:randomUUID(),schemaVersion:1,mode:"upsert",rows});
  const sample=(date,area,asset,amount,weight)=>({observedAt:"2028-"+date+":00:00Z",area,asset,amount,weight});
  const rows=[sample("02-29T04","West","One",4,1),sample("02-29T05","West","One",8,2),
    sample("02-29T06","East","Two",12,1),sample("02-29T07","East","Three",16,0),
    sample("02-29T08","East",null,null,9),sample("03-01T04","East","Three",0,0),
    sample("03-02T03","West","One",6,-1),sample("03-03T03","West",null,null,null),
    sample("03-04T03","West","One",3,null),sample("03-05T05","West","One",999999999999999,1),
    sample("03-05T06","West","Two",999999999999998,1)];
  await send(rows);
  const base={name:"Amount",owner:"Editor",description:"",datasetId:schema.id,valueField:"amount",
    dimensions:["area","asset"],precision:2,unit:"items"};
  const condition={field:"area",equalsValue:"West"};
  const period={from:"2028-02-29",to:"2028-03-01"};
  const range=new URLSearchParams(period);
  const previewSum=async (aggregation,more={},query="")=>(await api("/metrics/preview?"+range+query,
    {...base,key:"check_sum",aggregation,...more})).points;
  assert.deepEqual((await previewSum("sum",{},"&groupBy=area")).map(p=>[p.group,p.value,!!p.missingSummand]),
    [["East",28,true],["West",12,false]]);
  assert.ok(!(await previewSum("sumIf",{condition}))[0].missingSummand);
  assert.equal((await previewSum("sumIf",{condition:{...condition,equalsValue:"East"}}))[0].missingSummand,true);
  await api("/metrics/preview?"+range+"&filters.area=West",{...base,key:"check_sum",aggregation:"sum"},400);
  const cases=[
    ["countDistinct",3,{valueField:"asset"}],["median",10],["p50",10],["p75",13],
    ["p90",14.8],["p95",15.4],["p99",15.88],["weightedAvg",8,{weightField:"weight"}],
    ["sumIf",12,{condition,goal:{direction:"atMost",target:"12"}}],["countIf",2,{condition,valueField:null}],
    ["percentOfTotal",100,{unit:"%"}]
  ];
  const widgets=[],metrics=[];
  for(const [aggregation,value,options] of cases){
    const key="sample_"+aggregation.toLowerCase();
    const definition={...base,key,aggregation,...options};
    const proposed=await api("/metrics/preview?"+range,definition);
    assert.equal(proposed.points[0]?.value,value,aggregation);
    if(aggregation==="sumIf")assert.equal(proposed.goalMet,true);
    const metric=await api("/metrics",definition,201);
    metrics.push(metric);
    const i=widgets.length;
    widgets.push({id:randomUUID(),type:"kpi",interval:"total",metricId:metric.id,metricVersion:1,
      title:aggregation,filterField:schema.fields[0].id,
      layout:{x:i%3*4,y:Math.floor(i/3)*4,width:4,height:4}});
  }
  const path=kind=>"/metrics/sample_"+kind.toLowerCase()+"/values?";
  const get=async(kind,query=range)=>(await api(path(kind)+query)).points;
  const byArea="&groupBy=area";
  assert.deepEqual((await get("p75",range+byArea)).map(p=>p.value),[15,7]);
  assert.deepEqual((await get("percentOfTotal",range+byArea)).map(p=>p.value),[70,30]);
  assert.equal((await get("percentOfTotal",range+byArea+"&filter.area=East"))[0].value,100);
  assert.equal((await get("countDistinct",range+"&filter.area=West"))[0].value,1);
  assert.equal((await get("countIf",range+"&filter.area=East"))[0].value,0);
  assert.equal((await get("sumIf",range+"&filter.area=East"))[0].value,0);
  const march=day=>"from=2028-03-0"+day+"&to=2028-03-0"+(day+1);
  assert.equal((await get("weightedAvg",march(1)))[0].value,null);
  assert.equal((await get("weightedAvg",march(4)))[0].value,null);
  assert.equal((await get("percentOfTotal",march(1)))[0].value,null);
  assert.equal((await get("p50",march(3)))[0].value,null);
  assert.equal((await get("p99",march(5)))[0].exactValue,"999999999999998.99");
  assert.equal((await api(path("weightedAvg")+march(2),undefined,422)).code,"negative_weight");
  assert.deepEqual((await get("p75","from=2028-02-29&to=2028-03-02&interval=month")).map(p=>p.value),[13,0]);
  assert.equal((await api("/metrics/preview?"+range,{...base,key:"bad",aggregation:"weightedAvg",
    weightField:"asset"},422)).code,"incompatible_aggregation");

  const analyzed=(analysis,x)=>({...widgets[8],id:randomUUID(),analysis,layout:{x,y:16,width:4,height:5}});
  const trend=analyzed({mode:"previousYear",sparkline:true,weekdays:[2]},0);
  const closed={...analyzed({holidays:[period.from]},4),emptyDisplay:"guidance"};
  const rolling={...analyzed({mode:"rolling7"},8),type:"line",interval:"day"};
  const month={...analyzed({mode:"previousMonth"},0),...period};
  month.layout.y=22;
  const stack={...widgets[9],id:randomUUID(),type:"stackedBar",interval:"day",groupBy:"area",
    layout:{x:4,y:22,width:8,height:5}};
  widgets.push(trend,closed,rolling,month,stack);
  const board=await api("/dashboards",{name:"Sample readings"},201);
  const url="/dashboards/"+board.id;
  const page={id:randomUUID(),name:"Report",sections:[{id:randomUUID(),name:"Readings",widgets}]};
  await api(url+"/draft",{name:"Sample readings",pages:[page],...period},200,"PUT",1);
  const unsupported={...page,sections:[{...page.sections[0],widgets:[{...closed,emptyDisplay:"zero"}]}]};
  await api(url+"/draft",{name:"Sample readings",pages:[unsupported],...period},422,"PUT",2);
  for(const analysis of [{weekdays:[]},{weekdays:[1,1]},{mode:"rolling7"},{mode:"unknown"}]){
    const invalid={...page,sections:[{...page.sections[0],widgets:[analyzed(analysis,0)]}]};
    await api(url+"/draft",{name:"Sample readings",pages:[invalid],...period},422,"PUT",2);
  }
  const current=(await (await fetch(origin+"/api/v1/projects",{headers})).json()).find(p=>p.id===projectId);
  const published=await api(url+"/publish?audienceRevision="+current.revision,{},200,"POST",2);
  assert.equal(published.design.pages[0].sections[0].widgets.find(w=>w.id===closed.id).emptyDisplay,"guidance");
  const series=url+"/pages/"+page.id+"/series?publication="+published.revision+"&"+range;
  const readings=await api(series);
  assert.equal(readings[month.id].previous.from,"2028-01-29");
  assert.equal(readings[month.id].previous.to,"2028-01-30");
  assert.deepEqual(readings[stack.id].points.map(p=>p.value),[0,2]);
  assert.equal(readings[trend.id].previous.from,"2027-02-28");
  assert.equal(readings[trend.id].sparkline[0].value,12);
  assert.equal(readings[closed.id].points[0]?.value??null,null);
  assert.equal(readings[rolling.id].points[0].value,12);
  await send([{...rows[6],weight:1}]);
  const extended=await api(series.replace("2028-03-01","2028-03-03"));
  const widgetUrl=url+"/widgets/"+rolling.id+"/data?publication="+published.revision;
  const single=await api(widgetUrl+"&from=2028-02-29&to=2028-03-03");
  assert.deepEqual(single.points,extended[rolling.id].points);
  assert.equal(extended[trend.id].points[0].value,12);
  assert.equal(extended[rolling.id].points.at(-1).value,6);
  assert.equal(extended[closed.id].points[0].value,6);
  const subject="statistics-reader";
  await api("/integrations",{subject,profile:"viewer",datasets:[schema.id],
    expires:new Date(Date.now()+3600000).toISOString()},201);
  const client=new Client({name:"statistics-check",version:"0.1.0"});
  await client.connect(new StreamableHTTPClientTransport(new URL("/mcp/client",origin),{
    requestInit:{headers:{Authorization:"Bearer "+await token(subject,"mcp/client")}}
  }));
  try{
    const fixed={projectId,dashboardId:board.id,widgetId:month.id};
    for(const to of [period.from,"2028-02-28"]){
      const invalid={...period,to};
      const fixedUrl=url+"/widgets/"+month.id+"/data?"+new URLSearchParams(invalid);
      assert.equal((await api(fixedUrl,undefined,422)).code,"invalid_period");
      const rejected=await client.callTool({name:"get_widget_data",arguments:{...fixed,...invalid}});
      assert.equal(rejected.structuredContent.code,"invalid_period");
    }
    for(const count of [1,50,51]){
      const filters={area:Array(count).fill("West")};
      const args={projectId,metricKey:"sample_sumif",...period,filters};
      const reply=await client.callTool({name:"query_metric",arguments:args});
      const rest=await api(path("sumIf")+range+"&filter.area=West".repeat(count),undefined,count>50?400:200);
      if(count>50)assert.equal(reply.structuredContent.code,rest.code);
      else assert.deepEqual(reply.structuredContent.points,rest.points);
    }
    for(const q of ["filters.area=East","group=area","interval=day&interval=total",
      "groupBy=area&groupBy=asset","groupBy=asset&groupBy=area","filter.area=East&filters.area=West"]){
      assert.equal((await api(path("p75")+range+"&"+q,undefined,400)).code,"invalid_request");
    }
    for(const [i,[kind,expected]] of cases.entries()){
      const rest=await get(kind);
      assert.equal(rest[0].value,expected);
      assert.deepEqual(readings[widgets[i].id].points,rest);
      const result=await client.callTool({name:"query_metric",arguments:{projectId,metricKey:metrics[i].key,...period}});
      assert.ok(!result.isError,kind);
      assert.deepEqual(result.structuredContent.points,rest);
    }
    await send([{...rows[0],amount:null}]);
    const partial=await client.callTool({name:"query_metric",arguments:{projectId,metricKey:"sample_sumif",...period}});
    assert.equal(partial.structuredContent.points[0].missingSummand,true);
    assert.equal(partial.structuredContent.goalMet,null);
    assert.equal((await api(path("sumIf")+range)).goalMet,null);
    assert.deepEqual(partial.structuredContent.points,await get("sumIf"));
    assert.deepEqual((await api(series))[widgets[8].id].points,partial.structuredContent.points);
    const trendQuery={projectId,dashboardId:board.id,widgetId:rolling.id,from:period.from,to:"2028-03-03"};
    const readTrend=async()=>client.callTool({name:"get_widget_data",arguments:trendQuery});
    const incomplete=await api(widgetUrl+"&from=2028-02-29&to=2028-03-03");
    assert.equal(incomplete.points.at(-1).missingSummand,true);
    assert.deepEqual((await readTrend()).structuredContent.points,incomplete.points);
    await send([rows[0]]);
    assert.deepEqual((await readTrend()).structuredContent.points,single.points);
  }finally{await client.close();}
  await send([{...rows[3],amount:20}]);
  assert.equal((await api(series))[widgets[3].id].points[0].value,14);
  assert.equal((await get("p75"))[0].value,14);
  console.log("Statistical calculations, precision, filters, correction refresh and REST/MCP/widget parity passed");
}
