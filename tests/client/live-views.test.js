import test from "node:test";
import assert from "node:assert/strict";
import {effective,selection,viewPath,savedId} from "../../client/live-views.js";

test("saved selection keeps stable IDs, dates and alternatives without browser notes",()=>{
  const values=["west","east"];
  const dates={from:"2028-02-01",to:"2028-03-01"};
  const period={...dates,"filter.region":values,"filter.store":"central","filter.none":"",note:"private"};
  const saved=selection(period,"fixed");
  values.pop();
  assert.deepEqual(saved,{...dates,period:"fixed",filters:[
    {field:"region",values:["west","east"]},{field:"store",values:["central"]}]});
  const restored=effective({selection:saved});
  assert.deepEqual(restored,{...dates,"filter.region":["west","east"],"filter.store":"central"});
  restored["filter.region"].pop();
  assert.equal(saved.filters[0].values.length,2);
});

test("a named view link contains identifiers only and survives the authenticated route parser",()=>{
  const id="a30cbd07-ce3a-42ba-8511-15597d288089";
  const path=viewPath("orders",{dashboard:"board",page:"page",id,name:"sensitive",
    selection:{filters:[{values:["private"]}]}});
  assert.equal(path,"/orders/overview/board/page#view=saved-"+id);
  assert.equal(savedId(new URL(path,"https://example.invalid").hash),id);
  assert.equal(savedId("#view=saved-../favorites"),undefined);
  assert.equal(savedId("#view=%7B%7D"),undefined);
});
