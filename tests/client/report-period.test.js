import test from "node:test";
import assert from "node:assert/strict";
import {monthWindow,inclusive} from "../../client/report-period.js";
test("month shortcuts use the reporting calendar, including the leap day",()=>{
  const now=new Date("2028-03-01T00:30:00Z");
  assert.deepEqual(monthWindow(3,"UTC",now),{from:"2027-12-01",to:"2028-03-01"});
  assert.deepEqual(monthWindow(0,"America/New_York",now),{from:"2028-02-01",to:"2028-03-01"});
  assert.equal(inclusive("2028-03-01"),"2028-02-29");
});
