import assert from "node:assert/strict";
import test from "node:test";
import {sourceChanges} from "../../client/proposal-changes.js";

test("Review distinguishes new catalog versions from new observations without moving the pin",()=>{
  const pin={version:1,latest:1,revision:2,imported:null,changed:null};
  assert.deepEqual(sourceChanges(pin,{...pin}),[]);
  assert.deepEqual(sourceChanges(pin,{...pin,latest:2,revision:4,imported:"2028-01-03",changed:"2028-01-03"}),
    ["Latest metric v1 → v2","Dataset revision 2 → 4","New delivery","Observations changed"]);
  assert.deepEqual(sourceChanges(pin,{...pin,changed:"2028-02-01"}),["Observations changed"]);
});
