import test from "node:test";
import assert from "node:assert/strict";
import {parseRoute} from "../../client/routes.js";
import {rememberLink,consumeLink} from "../../client/explore.js";
import {effective,selection,viewPath,savedId,impact,publicationImpact} from "../../client/live-views.js";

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
  const {pathname,hash}=new URL(path,"https://example.invalid");
  assert.equal(savedId(hash),id);
  assert.equal(parseRoute(pathname,hash,false).sub,"page");
  const values=new Map();
  const storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
  rememberLink(storage,pathname,hash,1);
  assert.equal(consumeLink(storage,pathname,2),hash);
  assert.equal(consumeLink(storage,pathname,3),"");
  assert.equal(savedId("#view=saved-../favorites"),undefined);
  assert.equal(savedId("#view=%7B%7D"),undefined);
});

test("republication warns about missing pages, broken links and retired choices",()=>{
  const view={name:"Review",team:true,page:"page",selection:{filters:[{field:"f",values:["west"]}]}};
  const widget={metricId:"sales",metricVersion:1,title:"Volume",filters:["f"]};
  const pages=[{id:"page",sections:[{widgets:[widget]}]}];
  const field={id:"f",name:"Region",allowed:["west","east"]};
  const metrics=[{id:"sales",version:1,schema:{fields:[field]}}];
  assert.deepEqual(impact(view,pages,metrics),[]);
  assert.match(impact(view,[],metrics)[0],/page was removed/);
  field.allowed=["east"];
  assert.match(impact(view,pages,metrics)[0],/Retired choices for Region · west/);
  widget.filters=[];
  assert.match(impact(view,pages,metrics)[0],/Filter removed/);
  const preview=publicationImpact([view,{...view,name:"personal",team:false}],pages,metrics);
  assert.match(preview,/Broken selections · 1/);
  assert.doesNotMatch(preview,/personal/);
});
