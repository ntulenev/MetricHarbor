import test from "node:test";
import assert from "node:assert/strict";
import {stack,windowOf,cellIndex,checkChart} from "../../client/advanced-series.js";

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

test("Range paging and pointer inspection stay inside visible buckets",()=>{
  assert.deepEqual(windowOf(3,10,12),{start:0,count:3});
  assert.deepEqual(windowOf(21,19,7),{start:14,count:7});
  assert.equal(cellIndex(-10,300,3),0);
  assert.equal(cellIndex(100,300,3),1);
  assert.equal(cellIndex(301,300,3),2);
});
