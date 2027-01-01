import test from "node:test";
import assert from "node:assert/strict";
import {draftQuery,draftReading,samplePeriod} from "../../client/metric-draft.js";

test("the guided month includes the last observation in local time across leap day and DST",()=>{
  assert.deepEqual(samplePeriod("2028-03-01T01:00Z","America/New_York"),{from:"2028-01-31",to:"2028-03-01"});
  assert.deepEqual(samplePeriod(undefined,"America/New_York",new Date("2028-03-18T12:00Z")),
    {from:"2028-02-18",to:"2028-03-19"});
});

test("preview allows only selected dimensions and encodes exact filter values",()=>{
  const values={from:"2028-02-29",to:"2028-03-01",previewFilter:"store",previewValue:"&+1",breakdown:"region"};
  assert.equal(draftQuery(values,["region","store"]),
    "/metrics/preview?from=2028-02-29&to=2028-03-01&filter.store=%26%2B1&groupBy=region");
  assert.throws(()=>draftQuery(values,["store"]),/breakdown/);
  assert.throws(()=>draftQuery(values,["region"]),/filter dimension/);
  assert.throws(()=>draftQuery({...values,previewValue:""},["store","region"]),/Enter a value/);
  assert.throws(()=>draftQuery({...values,to:values.from},[]),/date/);
});

test("a missing or empty period is distinct from a measured zero",()=>{
  const read=points=>draftReading({points,unit:"orders",precision:0},"sum",false);
  assert.equal(read([]).caption,"No observations in this period");
  assert.equal(read([{value:null}]).caption,"No measured value");
  assert.equal(read([{value:0}]).caption,"0 orders");
});

test("sum the exact contributions only when additive and cap the table independently",()=>{
  const report={points:[{group:"North",value:12},{group:"South",value:8}],unit:"orders",precision:0};
  assert.equal(draftReading(report,"sum",true).expression,"12 + 8 = 20");
  assert.equal(draftReading(report,"avg",true).caption,"2 measured groups · orders");
  const many=draftReading({...report,points:Array(60).fill({group:null,value:9,exactValue:"0.1"})},"sum",true);
  assert.equal(many.rows.length,50);
  assert.ok(many.more);
  assert.equal(many.caption,"6 orders");
  assert.equal(many.expression,"");
});