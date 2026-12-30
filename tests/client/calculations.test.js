import assert from "node:assert/strict";
import test from "node:test";
import {accepts,possible,calculationInputs} from "../../client/calculations.js";

test("the editor permits compatible statistical inputs only",()=>{
  const number={type:"number"},label={type:"text"},prepared={...number,prepared:true};
  assert.ok(accepts("countDistinct",label));
  assert.ok(!accepts("p75",label));
  assert.ok(!possible("p99",[prepared]));
  assert.ok(!possible("weightedAvg",[number,prepared]));
  assert.ok(possible("weightedAvg",[number,number]));
  assert.ok(possible("countIf",[label]));
});

test("changes between calculations drop hidden settings",()=>{
  const data={aggregation:"countIf",valueField:"amount",conditionField:"zone",equalsValue:"West",weightField:"size"};
  assert.deepEqual(calculationInputs(data),{valueField:null,condition:{field:"zone",equalsValue:"West"},
    weightField:null,denominatorField:null});
  assert.deepEqual(calculationInputs({...data,aggregation:"weightedAvg"}),{
    valueField:"amount",weightField:"size",condition:null,denominatorField:null});
});
