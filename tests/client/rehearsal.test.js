import test from "node:test";
import assert from "node:assert/strict";
import {assess} from "../../build/check-rehearsal.mjs";
import {versionTag} from "../version.mjs";

test("require measured recovery, access quarantine, receipt reconciliation and approved limits",()=>{
  const ready={tag:versionTag,objectivesApproved:true,inventoryMatched:true,freshSignIn:true,
    previousAccessDenied:true,alertsReceived:true,interruptionRecovered:true,isolatedRestore:true,
    restoreMs:3000,targetRestoreMs:4000,cutoffAgeMs:100,targetCutoffAgeMs:100,
    batchesAfterCutoff:2,batchesReconciled:2,peakBytes:1000,reservedBytes:500,volumeBytes:1500};
  assert.deepEqual(assess(ready).failed,[]);
  assert.deepEqual(assess({...ready,alertsReceived:false,restoreMs:4100,volumeBytes:1400,batchesReconciled:1}).failed,
    ["alertsReceived","restoreMs","batchesReconciled","volumeBytes"]);
  assert.throws(()=>assess({...ready,targetCutoffAgeMs:undefined}),/targetCutoffAgeMs/);
});
