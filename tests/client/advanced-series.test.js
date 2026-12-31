import {compatiblePanel} from "../../client/report-data.js";
import test from "node:test";
import assert from "node:assert/strict";
import {readingSlots,readPage} from "../../client/page-query.js";
import {navigateCell,toggleSeries,pairSeries,pairedScale,heatScale,intensity,stack,windowOf,cellIndex,checkChart} from "../../client/advanced-series.js";

test("Legend isolation is reversible and cannot hide the final reading",()=>{
  const names=["north","east","south"];
  const hidden=new Set();
  toggleSeries(names,hidden,"east",true);
  assert.deepEqual([...hidden],["north","south"]);
  toggleSeries(names,hidden,"east",true);
  assert.equal(hidden.size,0);
  for(const name of names)toggleSeries(names,hidden,name,false);
  assert.equal(hidden.size,0);
  toggleSeries(names,hidden,"east",false);
  toggleSeries(names,hidden,"east",false);
  assert.equal(hidden.size,0);
});

test("Heatmap navigation clamps columns and rows without trapping unrelated keys",()=>{
  assert.deepEqual(navigateCell("ArrowUp",0,0,4,2),{column:0,row:0});
  assert.deepEqual(navigateCell("ArrowDown",1,0,4,2),{column:1,row:1});
  assert.deepEqual(navigateCell("ArrowRight",3,1,4,2),{column:3,row:1});
  assert.deepEqual(navigateCell("Home",2,1,4,2),{column:0,row:1});
  assert.deepEqual(navigateCell("End",0,1,4,2),{column:3,row:1});
  assert.equal(navigateCell("ArrowDown",2,0,4,0),null);
  assert.equal(navigateCell("Tab",2,1,4,2),null);
});

test("Dual axes align zero and dates, preserve gaps, precision and the assigned side",()=>{
  const metric={id:"m",name:"Volume",unit:"runs",schema:{timeZone:"UTC"}};
  const other={...metric,id:"n",name:"Time",unit:"minutes"};
  const form={type:"dualAxis",interval:"day"};
  checkChart(form,metric,other);
  assert.throws(()=>checkChart(form,metric,metric));
  assert.throws(()=>checkChart(form,metric,{...other,unit:"RUNS"}));
  assert.throws(()=>checkChart(form,metric,{...other,schema:{timeZone:"Europe/Oslo"}}));
  const left={...form,from:"2028-02-28",to:"2028-03-02",unit:"runs",points:[{date:"2028-02-28",value:2}]};
  const right={...left,unit:"minutes",points:[{date:"2028-03-01",value:-150,exactValue:"-150.00"}]};
  const model=pairSeries(left,right,metric,other);
  assert.equal(model.labels[1],"2028-02-29");
  assert.equal(model.point(model.series[1].name,model.labels[0]),undefined);
  assert.equal(model.point(model.series[1].name,model.labels[2]).exactValue,"-150.00");
  assert.throws(()=>pairSeries(left,{...right,to:"2028-03-03"},metric,other));
  const [a,b]=pairedScale([left,right]);
  assert.equal(a.position(0),b.position(0));
  assert.equal(a.position(2),0);
  assert.equal(b.position(-150),1);
  assert.equal(pairedScale([{points:[]},left])[0].position(0),1);
  assert.equal(pairedScale([right,right])[1].position(0),0);
});

test("A right axis can cross the page boundary and keeps its own reading ID",async()=>{
  const widgets=Array.from({length:16},(_,i)=>({id:String(i)}));
  widgets[15].rightAxis={id:"other"};
  const slots=readingSlots(widgets);
  const calls=[];
  const data=await readPage(slots,async start=>{
    calls.push(start);
    return Object.fromEntries(slots.slice(start,start+16).map(w=>[w.id,{label:w.id}]));
  },()=>"shared",new AbortController().signal);
  assert.deepEqual(calls,[0,16]);
  assert.equal(data.other.label,"other");
  assert.equal(data[15].label,"15");
});

test("Signed stacks keep separate baselines and distinguish holes from zero",()=>{
  assert.deepEqual(stack([2,-3,null,0,-1,7]),{
    positive:9,negative:-4,complete:false,
    segments:[{base:0,end:2},{base:0,end:-3},null,{base:2,end:2},{base:-3,end:-4},{base:2,end:9}]
  });
  assert.equal(stack([0,2]).complete,true);
  const form={type:"stackedBar",interval:"day",group:"team"};
  const metric={dimensions:["team"],aggregation:"sum"};
  checkChart(form,metric);
  assert.throws(()=>checkChart(form,{...metric,aggregation:"avg"}));
  assert.throws(()=>checkChart({...form,interval:"total"},metric));
});

test("Heatmaps use a consistent signed scale and separate missing measurements from zero",()=>{
  const domain=heatScale([{value:-10},{value:5},{value:0},{value:null}]);
  assert.deepEqual(domain,{low:-10,high:5,extent:10});
  assert.equal(intensity(null,10),null);
  assert.equal(intensity(0,0),0);
  assert.equal(intensity(-10,10),-1);
  assert.equal(intensity(5,10),-intensity(-5,10));
  assert.ok(intensity(5,10)>intensity(2,10));
  checkChart({type:"heatmap",interval:"month",group:"area"},{aggregation:"avg",dimensions:["area"]});
});

test("Range paging and pointer inspection stay inside visible buckets",()=>{
  assert.deepEqual(windowOf(3,10,12),{start:0,count:3});
  assert.deepEqual(windowOf(21,19,7),{start:14,count:7});
  assert.equal(cellIndex(-10,300,3),0);
  assert.equal(cellIndex(100,300,3),1);
  assert.equal(cellIndex(301,300,3),2);
});

test("conditional sums and counts are additive and shares stay separate from ordinary stacks",()=>{
  const metric={dimensions:["area"]};
  const form={type:"stackedBar",interval:"day",group:"area"};
  for(const aggregation of ["countIf","sumIf"]){
    assert.doesNotThrow(()=>checkChart(form,{...metric,aggregation}));
    assert.doesNotThrow(()=>checkChart({...form,type:"ring",interval:"total"},{...metric,aggregation}));
  }
  for(const aggregation of ["countDistinct","p95","percentOfTotal"])
    assert.throws(()=>checkChart(form,{...metric,aggregation}));
  assert.doesNotThrow(()=>checkChart({...form,type:"shareBar"},{...metric,aggregation:"percentOfTotal"}));
  assert.throws(()=>checkChart({...form,type:"shareBar"},{...metric,aggregation:"ratioOfSums"}),/independent rates/);
  assert.doesNotThrow(()=>checkChart({...form,type:"bar"},{...metric,aggregation:"ratioOfSums"}));
});

test("combined panels refuse time analysis but allow totals of conditional counts",()=>{
  const metrics=[{aggregation:"countIf"},{aggregation:"sumIf"}];
  const panel={mode:"matrix",totals:true};
  assert.equal(compatiblePanel(panel,[{},{}],metrics).totals,true);
  assert.throws(()=>compatiblePanel(panel,[{analysis:{mode:"rolling7"}},{}],metrics),/time analysis/);
});

test("count ticks stay integral without forcing the paired rate to round",()=>{
  for(const count of [0,1,2,30,33,999999,-8]){
    const [orders,rate]=pairedScale([
      {precision:0,points:[{value:count}]},
      {precision:3,points:[{value:0.500}]}
    ]);
    assert.ok(orders.ticks.every(Number.isInteger));
    assert.ok(orders.position(count)>=0&&orders.position(count)<=1);
    assert.equal(orders.position(0),rate.position(0));
    assert.ok(rate.ticks.includes(0.25));
  }
});
