import assert from "node:assert/strict";
import {test} from "node:test";
import {reportingRule} from "../../client/reporting.js";

test("reporting rules preserve commas and case and clear disabled fields",()=>{
  const values={period:"weekly",grace:"6",minimum:"12",groupField:"team",groups:"East, West\r\n north\nNorth\n"};
  assert.deepEqual(reportingRule(values),{period:"weekly",graceHours:6,minimumRows:12,groupField:"team",
    groups:["East, West","north","North"]});
  assert.deepEqual(reportingRule({...values,period:"off"}),
    {period:"off",graceHours:0,minimumRows:1,groupField:null,groups:[]});
});

test("incomplete or duplicated group requirements are refused before saving",()=>{
  const values={period:"daily",grace:"0",minimum:"1",groupField:"team",groups:"East"};
  assert.throws(()=>reportingRule({...values,groupField:""}),/text field/);
  assert.throws(()=>reportingRule({...values,groups:"  "}),/text field/);
  assert.throws(()=>reportingRule({...values,groups:"East\nEast"}),/only once/);
  assert.throws(()=>reportingRule({...values,groups:"X".repeat(161)}),/160/);
});
