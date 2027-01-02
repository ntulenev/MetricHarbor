import test from "node:test";
import assert from "node:assert/strict";
import {references} from "../../client/metric-comparison.js";
import {compare,constraints,appliedFilters,personal} from "../../client/views.js";
import {editorDesign,summary,validDraft,differences} from "../../client/history.js";

test("personal favorites are scoped to a reader and project and unavailable to shared viewers",()=>{
  const values=new Map();
  const previous=Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
    setItem:(key,value)=>values.set(key,value),getItem:key=>values.get(key),removeItem:key=>values.delete(key),
  }});
  try{
    const reader=(account="reader",project="example",flags={})=>personal({project:{id:project},me:{id:account,...flags}});
    reader().put("favorite/board",{saved:true});
    assert.equal(reader().favorite("board"),true);
    assert.equal(reader("other").favorite("board"),false);
    assert.equal(reader("reader","other").favorite("board"),false);
    for(const mode of ["publicView","demo","preview"]){
      const guest=reader("reader","example",{[mode]:true});
      assert.equal(guest.favorite("board"),false);
      guest.put("favorite/board",null);
    }
    assert.equal(reader().favorite("board"),true);
    reader().put("favorite/board",null);
    assert.equal(reader().favorite("board"),false);
  }finally{
    if(previous)Object.defineProperty(globalThis,"localStorage",previous);
    else delete globalThis.localStorage;
  }
});

test("ratio of sums preserves zero, signed values and an undefined denominator",()=>{
  const points=[{exactValue:"-5"},{exactValue:"20"}];
  assert.deepEqual(compare(points,5),{total:"15",ratio:"3",delta:"10",percent:"300.00",met:null});
  assert.equal(compare(points,0).ratio,null);
});

test("reference choices match unit and calendar, require additive values and retain distinct versions",()=>{
  const metric={id:"orders",version:1,aggregation:"sum",unit:"orders",schema:{timeZone:"UTC"}};
  const items=[metric,{...metric,version:2},{...metric,id:"users",unit:"users"},
    {...metric,id:"latest",aggregation:"last"},{...metric,id:"offset",schema:{timeZone:"Europe/Oslo"}}];
  assert.deepEqual(references(metric,items),items.slice(0,2));
});

test("metric information identifies combined filters and distinguishes no matches",()=>{
  const metric={dimensions:[{name:"Region",key:"area"}]};
  assert.equal(appliedFilters(metric,{anyOf:{area:["North","South"]}}),"Region · North or South");
  assert.equal(appliedFilters(metric,{emptyIntersection:true}),"No matching values");
  assert.equal(appliedFilters(metric,{}),"All values");
});

test("convert retained page identifiers and layout without altering labels",()=>{
  const design=editorDesign({Name:"Value",Start:{Value:"id"},Pages:[
    {Id:{Value:"id"},Name:"Report",Sections:[{Name:"Daily",Widgets:[
      {MetricId:{Value:"sales"},Title:"Sales",Type:"bar",MetricVersion:2,Layout:{X:1,Y:2}}
    ]}]}
  ]});
  assert.equal(design.start,design.pages[0].id);
  assert.equal(design.name,"Value");
  assert.match(summary(design).at(-1)[3],/bar · metric sales v2/);
  assert.equal(validDraft(design),false);
  const changed=structuredClone(design);
  changed.pages[0].sections[0].widgets[0].groupBy="category";
  assert.equal(differences(design,changed).length,1);
});

test("exact comparisons preserve missing observations and distinguish conflicting constraints",()=>{
  const partial=[{exactValue:"8",missingSummand:true}];
  for(const item of [compare(partial,13,"5"),compare([{value:13}],partial,"5")]){
    for(const key of ["delta","ratio","percent","met"])assert.equal(item[key],null);
  }
  assert.equal(compare([{value:null}],3).total,null);
  assert.equal(compare([{value:0}],0).total,"0");
  assert.equal(compare([{exactValue:"0.3"},{exactValue:"-0.2"}],2,"0.1").met,true);
  assert.equal(compare([{value:10}],[{value:4},{value:8}]).percent,"83.33");
  assert.equal(compare([{value:10}],[{value:0}]).ratio,null);
  assert.match(constraints({pageFilters:{store:"A"},localFilters:{store:"B"},emptyIntersection:true}),
    /Page .*"A".*Widget .*"B".*No intersection/);
});
