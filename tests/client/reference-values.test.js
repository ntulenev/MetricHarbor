import test from "node:test";
import assert from "node:assert/strict";
import {quantity,dayTotal,reference,checkReadings} from "../../build/reference-values.mjs";

test("reference checks reject swapped series, dates, missing buckets and cross-project data",()=>{
  assert.equal(dayTotal(2,3,100),Array.from({length:20},(_,i)=>quantity(2,3,100,i)).reduce((a,b)=>a+b));
  for(const period of [0,1]){
    const source=reference(2,period,1);
    assert.equal(source.length,period?36:90);
    checkReadings(source,2,period,1);
    for(const invalid of [reference(2,period,2),reference(3,period,1),source.slice(1),[...source].reverse()])
      assert.throws(()=>checkReadings(invalid,2,period,1),/Unexpected series/);
  }
});
