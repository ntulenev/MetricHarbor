import {test} from "node:test";
import assert from "node:assert/strict";
import {nextRuns} from "../../client/review-calendar.js";

test("review dates use local reporting month when UTC has already rolled over",()=>{
  const now=new Date("2028-03-01T01:00:00Z");
  assert.deepEqual(nextRuns(now,"America/New_York","monthly"),["2028-03-01","2028-04-01"]);
  assert.deepEqual(nextRuns(now,"UTC","monthly"),["2028-04-01","2028-05-01"]);
});

test("weekly reports stay on Monday through the spring clock change",()=>{
  assert.deepEqual(nextRuns(new Date("2028-03-12T10:00:00Z"),"America/New_York","weekly"),
    ["2028-03-13","2028-03-20"]);
});
