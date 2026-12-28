import test from "node:test";
import assert from "node:assert/strict";
import {compare} from "../../client/views.js";
import {editorDesign,summary} from "../../client/history.js";

test("ratio of sums preserves zero, signed values and an undefined denominator",()=>{
  const points=[{exactValue:"-5"},{exactValue:"20"}];
  assert.deepEqual(compare(points,5),{total:15,ratio:3,delta:10});
  assert.equal(compare(points,0).ratio,null);
});

test("convert retained page identifiers and layout without altering labels",()=>{
  const design=editorDesign({Name:"Value",Start:{Value:"id"},Pages:[
    {Id:{Value:"id"},Name:"Report",Sections:[{Name:"Daily",Widgets:[
      {MetricId:{Value:"sales"},Title:"Sales",Type:"bar",MetricVersion:2,Layout:{X:1,Y:2}}
    ]}]}
  ]});
  assert.equal(design.start,design.pages[0].id);
  assert.equal(design.name,"Value");
  assert.deepEqual(summary(design),[["Report","Daily","Sales · bar v2"]]);
});
