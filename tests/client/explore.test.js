import test from "node:test";
import assert from "node:assert/strict";
import {fragment,restoreFilters,crossFilter,highlightKey} from "../../client/explore.js";
import {parseRoute} from "../../client/routes.js";

const dates={from:"2028-02-01",to:"2028-03-01"};
const metric={schema:{fields:[{id:"zone",key:"area"}]}};
const fields=new Map([["zone",{ids:["zone","region"]}]]);
test("links keep filter values out of the request path and validate the current publication",()=>{
  const selected={...dates,"filter.zone":["A+B","North & East"]};
  const hash=fragment(selected,"page");
  assert.equal(parseRoute("/demo/sales/report",hash,false).alias,"sales");
  assert.deepEqual(restoreFilters(hash,"page",fields),selected);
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
