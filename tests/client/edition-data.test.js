import assert from "node:assert/strict";
import {test} from "node:test";
import {captureQuery,reportRows,revisionQuery} from "../../client/edition-data.js";

test("report selection preserves dates and repeated linked restrictions only",()=>{
  const q=new URLSearchParams(captureQuery("board","page",7,{from:"2028-02-29",to:"2028-03-01",
    "filter.a":["North","West"],"filter.b":"0",privateNote:"personal"}));
  assert.deepEqual(q.getAll("filter.a"),["North","West"]);
  assert.equal(q.get("filter.b"),"0");
  assert.equal(q.get("to"),"2028-03-01");
  assert.equal(q.get("publication"),"7");
  assert.equal(q.has("privateNote"),false);
});

test("capture CSV distinguishes missing values and exact decimals from live data",()=>{
  const data={metricKey:"orders",version:2,filters:{region:"West"},points:[
    {exactValue:"0"},{exactValue:"0.10000000000000001"},{exactValue:null}]};
  const edition={title:"Summary",readings:[{title:"Orders",data},{title:"Empty",data:{...data,points:[]}}]};
  const [heads,...rows]=reportRows(edition,false);
  assert.deepEqual(rows.map(row=>row[heads.indexOf("Exact value")]),["0","0.10000000000000001",null,undefined]);
  assert.equal(rows[0][0],"As reviewed");
  assert.equal(reportRows(edition,true)[1][0],"Live now");
});

test("a correction replays the original period, selection and source",()=>{
  const q=new URLSearchParams(revisionQuery({dashboard:"board",page:"A",publication:3,id:"original",
    selection:{from:"2028-02-29",to:"2028-03-01",filters:{area:"West"},anyOf:{team:["A","B"]}}}));
  assert.equal(q.get("previous"),"original");
  assert.equal(q.get("filter.area"),"West");
  assert.deepEqual(q.getAll("filter.team"),["A","B"]);
  assert.equal(q.get("to"),"2028-03-01");
});
