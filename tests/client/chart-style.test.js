import test from "node:test";
import assert from "node:assert/strict";
import {paletteFor,isolatedPoint} from "../../client/chart-style.js";
import {periodLabel,canLabelLines,chartData} from "../../client/series.js";

test("the plotted number and exact reader share a sparse index without rounding the original decimal",()=>{
  const source={from:"2028-03-01",to:"2028-03-03",interval:"day",unit:"orders",
    points:[{date:"2028-03-01",group:"North",value:2,exactValue:"1.999999999999999999"}]};
  const widget={type:"line",groupBy:"store"};
  const view=chartData(source,widget);
  assert.deepEqual(view.series[0].data,[2,null]);
  assert.equal(view.exact("North","2028-03-01"),"1.999999999999999999");
  assert.equal(view.exact("South","2028-03-01"),undefined);
  const categories=chartData({...source,points:[{group:"North",value:4,exactValue:"4.0"}]},widget);
  assert.equal(categories.exact("North",""),"4.0");
});

test("invisible custom colours and nearly identical adjacent series fall back to theme colours",()=>{
  assert.deepEqual(paletteFor("#fcfdff",["#FCFDFF","#24629e","#24639f","#c65a33"]),["#24629e","#c65a33"]);
  assert.deepEqual(paletteFor("#142740",["#142740","#87caff","#ffa378"]),["#87caff","#ffa378"]);
});

test("isolated points at the edges and between missing buckets need visible marks",()=>{
  const data=[0,null,1,2,null,-3,null,4];
  assert.deepEqual(data.map((_,i)=>isolatedPoint(data,i)),[true,false,false,false,false,true,false,true]);
  assert.ok(isolatedPoint([0],0));
});

test("calendar readings describe the days actually included",()=>{
  const data={from:"2028-02-16",to:"2028-03-01",interval:"week"};
  assert.equal(periodLabel("2028-02-14",data),"2028-02-16 – 2028-02-20 (partial)");
  assert.equal(periodLabel("2028-02-21",data),"2028-02-21 – 2028-02-27");
  assert.equal(periodLabel("2028-02-28",data),"2028-02-28 – 2028-02-29 (partial)");
  assert.equal(periodLabel("2028-02-01",{...data,interval:"month"}),"2028-02-16 – 2028-02-29 (partial)");
});

test("direct line labels must fit the measured width",()=>{
  const groups=[1,2].map(n=>({name:"WWWWWWWWW"+n,data:[n,n]}));
  assert.ok(canLabelLines(groups,700,400,()=>80));
  assert.equal(canLabelLines(groups,700,400,()=>110),false);
});
