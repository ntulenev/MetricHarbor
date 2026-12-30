import {test} from "node:test";
import assert from "node:assert/strict";
import {joinRows,plotRows,nines,percentLabel} from "../../client/report-data.js";
const points=[{group:"A",date:"2028-01-01",value:2},{group:"B",date:"2028-01-01",value:3},
  {group:"A",date:"2028-03-01",value:1},{group:"C",date:"2028-04-01",value:0}];
test("shares use complete buckets and never convert missing data to zero",()=>{
  const {rows,names}=plotRows(points,"shareBar",false,"items");
  assert.deepEqual(names,["A","B"]);
  assert.equal(rows[0].cells[0].share,40);
  assert.deepEqual(rows[2].cells,[null,null]);
  assert.ok(plotRows(points,"shareBar",true,"%").invalid);
});
test("quarter boundaries, keyed comparisons and availability labels",()=>{
  const {rows}=plotRows(points,"quarterBar",false,"items");
  assert.deepEqual(rows.map(r=>r.label),["2028 Q1","2028 Q2"]);
  assert.equal(rows[0].cells[0].value,3);
  assert.equal(joinRows([{points:[points[1]]},{points:[points[0]]}])[0].cells[0],null);
  assert.equal(nines(100),6);
  assert.notEqual(percentLabel(99.999999),percentLabel(100));
});
