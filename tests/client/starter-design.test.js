import test from "node:test";
import assert from "node:assert/strict";
import {starterPlan,starterDimensions} from "../../client/starter-design.js";
import {templateWidgets,parseTemplate} from "../../client/template-map.js";

const field={key:"area",name:"Area",id:"district",type:"text"};
const metric={id:"orders",version:7,key:"volume",name:"Orders",unit:"orders",aggregation:"sum",
  dimensions:["area"],schema:{grain:"instant",fields:[field,{key:"amount",id:"price"}]}};
const input={name:"  Sales review ",dimension:"district",from:"2028-02-01",to:"2028-03-01"};

test("starter pins one version across two pages, scopes filters and preserves an internal link",()=>{
  const plan=starterPlan(metric,input,"layout");
  assert.equal(plan.name,"Sales review");
  assert.deepEqual(plan.bindings,[{id:"orders",version:7,fields:["district"]}]);
  const template=parseTemplate(JSON.stringify(plan.template));
  assert.equal(template.pages.length,2);
  const widgets=templateWidgets(template);
  assert.deepEqual(widgets.map(w=>w.type),["kpi","line","bar","table"]);
  assert.deepEqual(widgets.map(w=>w.filter),["area","area",undefined,"area"]);
  assert.equal(widgets[2].detailPage,1);
  assert.equal(widgets[2].groupBy,"area");
  assert.ok(widgets.every(w=>w.metric===0));
  assert.equal(plan.widgets.length,widgets.length);
});

test("reject inaccessible fields, missing names and reversed periods before preview",()=>{
  assert.deepEqual(starterDimensions(metric),[field]);
  for(const change of [{name:" "},{dimension:"price"},{to:"2027-12-01"}])
    assert.throws(()=>starterPlan(metric,{...input,...change},"layout"));
});

test("the breakdown title fits the label limit even for a maximum-length field",()=>{
  const name="A".repeat(160);
  const source={...metric,schema:{...metric.schema,fields:[{...field,name}]}};
  const plan=starterPlan(source,input,"layout");
  const bar=templateWidgets(plan.template).find(w=>w.type==="bar");
  assert.equal(bar.title,name);
  assert.equal(bar.groupBy,"area");
});
