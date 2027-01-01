import test from "node:test";
import assert from "node:assert/strict";
import {accessQuery,scopedGrants} from "../../client/access-query.js";

const period={from:"2028-02-29",to:"2028-03-01"};
const metric={key:"volume",version:2,dimensions:["store","region"]};

test("REST and MCP agree on version, dates and single or repeated values",()=>{
  const choices=new Map([["filter.store",["north & west"]],["filter.region",["a+b","001"]]]);
  const {rest,tool}=accessQuery("project",metric,period,choices);
  const url=new URL(rest,"https://example.test");
  assert.equal(url.pathname,"/api/v1/projects/project/metrics/volume/values");
  assert.equal(url.searchParams.get("filter.store"),"north & west");
  assert.deepEqual(url.searchParams.getAll("filter.region"),["a+b","001"]);
  assert.equal(url.searchParams.get("version"),"2");
  assert.deepEqual(tool,{name:"query_metric",arguments:{projectId:"project",metricKey:"volume",version:2,
    ...period,interval:"total",filters:{store:"north & west",region:["a+b","001"]}}});
});

test("omit empty filters, reject unknown dimensions and invalid dates",()=>{
  assert.equal(accessQuery("p",metric,period,new Map([["filter.store",[]]])).tool.arguments.filters,undefined);
  assert.throws(()=>accessQuery("p",metric,period,new Map([["filter.unknown",["x"]]])),/Unknown/);
  assert.throws(()=>accessQuery("p",metric,{...period,to:period.from},new Map()),/date/);
});

test("only distinct live profiles with scope on the selected dataset count",()=>{
  const grant={subject:"reader",profile:"viewer",expires:"2028-03-01",datasets:["orders"]};
  const grants=[grant,{...grant,profile:"writer",subject:"loader"},{...grant,revoked:true},
    {...grant,profile:"monitor"},{...grant,expires:"2028-02-29"},{...grant,datasets:["other"]}];
  assert.deepEqual(scopedGrants(grants,"orders",Date.parse("2028-02-29")),[["reader"],["loader"]]);
});