import {test} from "node:test";
import assert from "node:assert/strict";
import {writerContract} from "../../client/writer-contract.js";

test("a writer handoff includes only active granted datasets and no private metadata",()=>{
  const grant={id:"grant",subject:"collector",profile:"writer",expires:"2030-01-01",datasets:["one","two"]};
  const exportFor=(change={})=>writerContract({id:"project",slug:"sample"},{...grant,...change},
    [{id:"one",version:2,fields:[],note:"private"},{id:"two",archived:true},{id:"three"}],"https://example.invalid",0);
  const kit=exportFor();
  assert.equal(kit.grantId,"grant");
  assert.deepEqual(kit.datasets.map(d=>d.id),["one"]);
  assert.deepEqual(kit.mcp.modes,["upsert"]);
  assert.deepEqual(kit.delivery.rest.modes,["append","upsert"]);
  assert.equal(kit.delivery.rest.example.mode,"append");
  assert.equal(kit.delivery.rest.queryOptions,false);
  assert.equal(kit.delivery.maxAutomatedChanges,25);
  assert.equal(kit.delivery.maxRows,1000);
  assert.equal(kit.replacement.missingOptional,"clear");
  assert.equal(kit.replacement.example.retain.notes,kit.replacement.example.original.notes);
  assert.equal(kit.replacement.example.clear.notes,null);
  assert.equal(kit.mcp.arguments.projectId,"project");
  assert.equal(kit.datasets[0].manualReview,"https://example.invalid/sample/deliveries/one");
  assert.match(kit.validation.version,/currentSchemaVersion/);
  assert.match(kit.validation.receipt,/Reconcile/);
  assert.equal(kit.validationFailure.receipt,false);
  assert.deepEqual(kit.validationFailure.deduplicateBy,["projectId","datasetId","runId"]);
  assert.doesNotMatch(JSON.stringify(kit),/private/);
  for(const change of [{profile:"viewer"},{revoked:true},{expires:"1960-01-01"},{datasets:[]}])
    assert.throws(()=>exportFor(change));
});
