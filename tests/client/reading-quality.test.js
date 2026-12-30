import test from "node:test";
import assert from "node:assert/strict";
import {readingQuality,expectedBuckets,freshness} from "../../client/reading-quality.js";
import {emptyMessage} from "../../client/widget-scope.js";
import {names,calculationHelp} from "../../client/calculations.js";

const data={from:"2028-02-26",to:"2028-03-02",interval:"day",timeZone:"UTC",points:[]};
test("completeness counts zero once, skips missing values and applies holidays before bucketing",()=>{
  const analysis={weekdays:[1,2,3,4,5],holidays:["2028-02-28"]};
  const points=[{date:"2028-02-29",value:0},{date:"2028-02-29",value:1,group:"Other"},
    {date:"2028-03-01",value:null}];
  const q=readingQuality({...data,points},{analysis});
  assert.equal(q.percent,50);
  assert.deepEqual(q.missing,["2028-03-01"]);
  assert.deepEqual([...expectedBuckets({...data,interval:"week"},analysis)],["2028-02-28"]);
  assert.deepEqual([...expectedBuckets({...data,interval:"month"},analysis)],["2028-02-01","2028-03-01"]);
  assert.equal(readingQuality({...data,interval:"total"},{}),null);
  assert.equal(readingQuality({...data,interval:"total",sparkline:points},{analysis}).percent,50);
});
test("local hour gaps respect daylight saving and repeated hours share an API bucket",()=>{
  const hourly={...data,timeZone:"America/New_York",interval:"hour"};
  assert.equal(expectedBuckets({...hourly,from:"2024-03-10",to:"2024-03-11"}).size,23);
  assert.equal(expectedBuckets({...hourly,from:"2024-11-03",to:"2024-11-04"}).size,24);
});
test("outliers require a large enough sample within each group and never alter values",()=>{
  const sample={...data,from:"2028-02-01",to:"2028-02-10"};
  const points=[...expectedBuckets(sample)].flatMap((date,i)=>[
    {date,group:"A",value:i===7?100:1},{date,group:"B",value:1000}]);
  const q=readingQuality({...sample,points},{});
  assert.equal(q.unusual.length,1);
  assert.equal(q.unusual[0].group,"A");
  assert.equal(points[14].value,100);
  assert.equal(readingQuality({...sample,points},{analysis:{mode:"cumulative"}}).eligible,false);
  assert.equal(readingQuality({...sample,points:points.slice(0,8)},{}).eligible,false);
});
test("missing and stale messages never silently substitute zero",()=>{
  assert.equal(emptyMessage(data,{emptyDisplay:"compact"}),"No data");
  assert.match(emptyMessage({...data,emptyIntersection:true},{emptyDisplay:"guidance"}),/filter/);
  assert.match(freshness({freshnessHours:4},{lastImportedAt:"2028-02-01",stale:true}),/Overdue/);
  assert.equal(freshness({},{}),"No delivery");
  for(const name of Object.keys(names))assert.ok(calculationHelp(name),name);
});

test("outliers retain cent differences past the safe numeric precision of the browser",()=>{
  const sample={...data,from:"2028-02-01",to:"2028-02-10"};
  const points=[...expectedBuckets(sample)].map((date,i)=>({
    date,value:1e15,exactValue:i===4?"999999999999999.99":"999999999999999.98"}));
  assert.deepEqual(readingQuality({...sample,points},{}).unusual,[points[4]]);
});
