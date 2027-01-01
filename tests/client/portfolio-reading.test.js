import test from "node:test";
import assert from "node:assert/strict";
import {bar,formula,mismatch} from "../../client/portfolio-reading.js";

test("negative and positive portfolio values sit on opposite sides of zero",()=>{
  assert.deepEqual(bar(-2,2,true),{state:"negative",left:0,width:50});
  assert.deepEqual(bar(2,2,true),{state:"positive",left:50,width:50});
  assert.equal(bar(null,0,false).state,"gap");
  assert.equal(bar(0,0,false).state,"zero");
  assert.equal(bar(2,2,false).width,100);
  assert.ok(bar(0.00001,2,true).width>0);
});

test("reader explanations separate conditions, weighting and paired ratios",()=>{
  assert.match(formula("ratioOfSums"),/paired denominators/);
  assert.match(formula("weightedAvg"),/weights/);
  assert.match(formula("sumIf"),/condition/);
  assert.equal(mismatch("denominator"),"Denominator");
});
