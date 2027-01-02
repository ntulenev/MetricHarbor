import test from "node:test";
import assert from "node:assert/strict";
import {fragment,restoreFilters,crossFilter,highlightKey,rememberLink,consumeLink} from "../../client/explore.js";
import {parseRoute} from "../../client/routes.js";

const dates={from:"2028-02-01",to:"2028-03-01"};
const metric={schema:{fields:[{id:"zone",key:"area"}]}};
const fields=new Map([["zone",{ids:["zone","region"]}]]);
test("links keep filter values out of the request path and validate the current publication",()=>{
  const selected={...dates,"filter.zone":["A+B","North & East"]};
  const hash=fragment(selected,"page");
  assert.equal(parseRoute("/demo/sales/report",hash,false).alias,"sales");
  assert.deepEqual(restoreFilters(hash,"page",fields),selected);
  const pinned=fragment(dates,"page",7);
  assert.deepEqual(restoreFilters(pinned,"page",fields,7),dates);
  assert.equal(restoreFilters(pinned,"page",fields,8),null);
  assert.equal(restoreFilters(hash,"other",fields),null);
  assert.equal(restoreFilters(hash,"page",new Map()),null);
  for(const period of [{...dates,from:"2028-02-30"},{...dates,"filter.zone":[null]},
    {...dates,"filter.zone":Array(51).fill("a")}]){
    assert.equal(restoreFilters(fragment(period,"page"),"page",fields),null);
  }
  assert.equal(restoreFilters("#view=%","page",fields),null);
});
test("drill by bucket and synchronized dimension without copying local filters",()=>{
  const widget={groupBy:"area",interval:"day"};
  const point={date:"2028-02-01",group:"North"};
  const range={...dates,to:"2028-02-02","filter.other":"extra"};
  const expected={...dates,to:range.to,"filter.zone":"North","filter.region":"North"};
  assert.deepEqual(crossFilter(fields,dates,widget,metric,point,range),expected);
  assert.equal(crossFilter(fields,expected,widget,metric,point,range),null);
  assert.equal(crossFilter(new Map(),dates,{...widget,from:dates.from},metric,point,range),null);
  assert.equal(highlightKey({interval:"total"},metric,widget),"group/zone");
  assert.notEqual(highlightKey({interval:"day",timeZone:"UTC"},metric,widget),
    highlightKey({interval:"day",timeZone:"Europe/Oslo"},metric,widget));
});

test("a sign-in handoff is tab-local, one-use, bound to the destination and expires",()=>{
  const store=new Map();
  const storage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
  const hash=fragment({...dates,"filter.zone":"North"},"page");
  const path="/demo/sales/report";
  rememberLink(storage,path,hash,1000);
  assert.equal(consumeLink(storage,path,2000),hash);
  assert.equal(consumeLink(storage,path,3000),"");
  rememberLink(storage,path,hash,1000);
  assert.equal(consumeLink(storage,"/demo/other",1500),"");
  assert.equal(store.size,0);
  rememberLink(storage,path,hash,1000);
  assert.equal(consumeLink(storage,path,601000),"");
  rememberLink(storage,path,hash,1000);
  rememberLink(storage,path,"",2000);
  assert.equal(store.size,0);
});
test("shared selections reject retired values of closed dimensions",()=>{
  const options=new Map([["zone",{enumerated:true,choices:new Set(["North","South"])}]]);
  const link=value=>fragment({...dates,"filter.zone":value},"page");
  assert.ok(restoreFilters(link("North"),"page",options));
  assert.equal(restoreFilters(link(["North","East"]),"page",options),null);
});
