import test from "node:test";
import assert from "node:assert/strict";
import {compare,constraints} from "../../client/views.js";
import {editorDesign,summary} from "../../client/history.js";

test("ratio of sums preserves zero, signed values and an undefined denominator",()=>{
  const points=[{exactValue:"-5"},{exactValue:"20"}];
  assert.deepEqual(compare(points,5),{total:"15",ratio:"3",delta:"10",percent:"300.00",met:null});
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

test("exact comparisons preserve missing observations and distinguish conflicting constraints",()=>{
  assert.equal(compare([{value:null}],3).total,null);
  assert.equal(compare([{value:0}],0).total,"0");
  assert.equal(compare([{exactValue:"0.3"},{exactValue:"-0.2"}],2,"0.1").met,true);
  assert.equal(compare([{value:10}],[{value:4},{value:8}]).percent,"83.33");
  assert.equal(compare([{value:10}],[{value:0}]).ratio,null);
  assert.match(constraints({pageFilters:{store:"A"},localFilters:{store:"B"},emptyIntersection:true}),
    /Page .*"A".*Widget .*"B".*No intersection/);
});
