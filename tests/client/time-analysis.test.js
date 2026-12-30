import test from "node:test";
import assert from "node:assert/strict";
import {analysisChoices,readAnalysis,sparkPath,days} from "../../client/time-analysis.js";

test("reporting calendars validate actual dates and keep ISO weekdays",()=>{
  const all=Object.fromEntries(days.map((day,i)=>["day"+i,day]));
  assert.equal(readAnalysis(all,false),null);
  assert.throws(()=>readAnalysis({},false));
  assert.throws(()=>readAnalysis({...all,holidays:"2027-02-29"},false));
  assert.throws(()=>readAnalysis({day1:true},true));
  assert.deepEqual(readAnalysis({day0:true,day4:true,holidays:"2028-02-29"},false).weekdays,[1,5]);
  assert.equal(analysisChoices({type:"line",interval:"day"},{aggregation:"median"}).length,0);
});
test("daily trend leaves gaps and describes direction",()=>{
  assert.equal(sparkPath([]),null);
  const plot=sparkPath([{date:"2028-02-28",value:7},{date:"2028-03-01",value:1}]);
  assert.equal(plot.trend,"Down");
  assert.doesNotMatch(plot.path,/L/);
});
