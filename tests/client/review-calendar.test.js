import {test} from "node:test";
import assert from "node:assert/strict";
import {nextRuns,projectedRuns} from "../../client/review-calendar.js";

test("review dates use local reporting month when UTC has already rolled over",()=>{
  const now=new Date("2028-03-01T01:00:00Z");
  assert.deepEqual(nextRuns(now,"America/New_York","monthly"),["2028-03-01","2028-04-01"]);
  assert.deepEqual(nextRuns(now,"UTC","monthly"),["2028-04-01","2028-05-01"]);
});

test("weekly reports stay on Monday through the spring clock change",()=>{
  assert.deepEqual(nextRuns(new Date("2028-03-12T10:00:00Z"),"America/New_York","weekly"),
    ["2028-03-13","2028-03-20"]);
});

test("annual draft estimates replace an enabled schedule and include paused reactivation",()=>{
  const capacity={weekly:53,monthly:13,annual:159};
  assert.equal(projectedRuns(capacity,"weekly"),212);
  assert.equal(projectedRuns(capacity,"monthly",{enabled:true,frequency:"weekly"}),119);
  assert.equal(projectedRuns(capacity,"weekly",{enabled:true,frequency:"weekly"}),159);
  assert.equal(projectedRuns(capacity,"monthly",{enabled:false,frequency:"monthly"}),172);
});
