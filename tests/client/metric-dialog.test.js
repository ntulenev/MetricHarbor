import test from "node:test";
import assert from "node:assert/strict";
import {calculationLabel,dateRange,dimensions,readingPath} from "../../client/metric-dialog.js";

const field={key:"area",name:"Region"};
const metric={key:"orders",version:2,dimensions:[field]};
const range={from:"2028-02-01",to:"2028-03-01"};

test("preview displays the actual inclusive dates and names the calculation",()=>{
  assert.match(dateRange(range.from,range.to),/29/);
  assert.equal(dateRange(range.to,range.from),"");
  assert.equal(calculationLabel("countRows"),"Row count");
  assert.equal(calculationLabel("last"),"Last value");
});

test("discovery and pinned metric dimensions map to the same filtered reading",()=>{
  const pinned={...metric,dimensions:["area"],schema:{fields:[field]}};
  assert.deepEqual(dimensions(pinned),dimensions(metric));
  const path=readingPath(pinned,range,"area","A&B = West");
  assert.equal(path,"/metrics/orders/values?from=2028-02-01&to=2028-03-01&version=2&interval=total&filter.area=A%26B+%3D+West");
  assert.equal(readingPath(metric,range,"area","A&B = West"),path);
});

test("a missing or invalid selection cannot silently broaden a filtered request",()=>{
  assert.throws(()=>readingPath(metric,range,"area",""),/Choose a filter/);
  assert.throws(()=>readingPath(metric,range,"other","north"),/Choose a filter/);
  assert.doesNotMatch(readingPath(metric,range,"",""),/filter/);
});
