import {test} from "node:test";
import assert from "node:assert/strict";
import {joinRows,plotRows,nines,percentLabel} from "../../client/report-data.js";
import {recordParts} from "../../client/series.js";

test("configured record columns preserve the complete published label and absent values",()=>{
  assert.deepEqual(recordParts("Item · Open · Notes · Extra",3),["Item","Open","Notes · Extra"]);
  assert.deepEqual(recordParts(null,2),["(Missing)",""]);
  assert.deepEqual(recordParts("Item",3),["Item","",""]);
});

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
  const trend=joinRows([{points:[{date:"2028-04-01",value:12}]},{points:[{date:"2028-01-01",value:2}]}]);
  assert.deepEqual(trend.map(r=>r.label),["2028-01-01","2028-04-01"]);
  assert.equal(trend[0].cells[0],null);
  assert.equal(nines(100),6);
  assert.notEqual(percentLabel(99.999999),percentLabel(100));
});

import {columnSum,compatiblePanel} from "../../client/report-data.js";
test("older reports cannot add rates or combine unlike keys",()=>{
  const matrix={mode:"matrix",totals:true};
  const members=[{groupBy:"region"},{groupBy:"region"}];
  assert.equal(compatiblePanel(matrix,members,[{aggregation:"avg"}]).totals,false);
  assert.throws(()=>compatiblePanel({mode:"stack"},members,[{aggregation:"ratioOfSums"}]));
  assert.throws(()=>compatiblePanel(matrix,[...members,{groupBy:"month"}],[]));
  assert.equal(columnSum([{value:null}]),null);
  assert.equal(columnSum([{value:0.1},{value:0.2}]),"0.3");
  assert.throws(()=>joinRows([{points:[points[0],points[0]]}]));
});

test("monthly report bars distinguish missing periods from measured zero",()=>{
  const range={interval:"month",from:"2027-12-01",to:"2028-07-01"};
  const model=plotRows(points,"labelBar",false,"items",range);
  assert.deepEqual(model.rows.map(r=>r.cells.find(Boolean)?.value??null),[null,2,null,1,0,null,null]);
  const quarters=plotRows(points,"quarterBar",false,"items",range);
  assert.deepEqual(quarters.rows.map(r=>r.label),["2027 Q4","2028 Q1","2028 Q2"]);
  assert.equal(quarters.rows[1].cells[0].value,3);
  assert.equal(plotRows(points,"labelBar",false,"items",{...range,interval:"total"}).rows.length,3);
});
