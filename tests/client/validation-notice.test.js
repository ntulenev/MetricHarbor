import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {validationNotice} from "../../examples/validation-notice.mjs";
import {writerContract} from "../../client/writer-contract.js";

test("the failure notice is safe, scoped and stable across attempts in one run",()=>{
  const kit=writerContract({id:"project",slug:"admin"},
    {profile:"writer",datasets:["one"],expires:"2030-01-01"},
    [{id:"one",fields:[],version:1}],"https://example.invalid",0);
  const failure={datasetId:"one",schemaVersion:1,runId:randomUUID(),batchId:randomUUID(),sourceRows:26,
    distinctKeys:26,code:"review_required",rows:["private"],token:"private"};
  const a=validationNotice(kit,failure);
  assert.equal(a.manualReview,"https://example.invalid/projects/admin/deliveries/one");
  assert.equal(a.report.code,"review_required");
  assert.deepEqual(Object.keys(a.report),kit.validationFailure.fields);
  assert.doesNotMatch(JSON.stringify(a),/private/);
  const retry=validationNotice(kit,{...failure,batchId:randomUUID(),code:"private"});
  assert.equal(retry.key,a.key);
  assert.equal(retry.report.code,"validation_failed");
  assert.throws(()=>validationNotice(kit,{...failure,datasetId:"two"}));
  assert.throws(()=>validationNotice(kit,{...failure,distinctKeys:50}));
});
