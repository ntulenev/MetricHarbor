import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {writerContract} from "../../client/writer-contract.js";
import {reviewValidation,reviewReceipt} from "../../examples/writer-decision.mjs";

const now=Date.parse("2028-01-01");
const kit=writerContract({id:"project",slug:"sample"},
  {id:"writer",subject:"collector",profile:"writer",datasets:["events"],expires:"2028-01-02"},
  [{id:"events",fields:[],version:3}],"https://example.invalid",now);
const plan={projectId:"project",datasetId:"events",batchId:randomUUID(),schemaVersion:3,sourceRows:30,
  distinctKeys:30,inserts:2,updates:25,transport:"mcp",mode:"upsert"};
const accepted={status:"accepted",batchId:plan.batchId,actor:kit.grantId,schemaVersion:3,
  inserted:2,updated:25,unchanged:3,rejected:0,inputCountKnown:true};
const forecast={...accepted,status:"valid",validationBasis:"forecast",currentSchemaVersion:3};

test("only a matching fresh forecast permits submission and a matching receipt confirms counts",()=>{
  assert.deepEqual(reviewValidation(kit,plan,forecast,now),{action:"submit"});
  assert.deepEqual(reviewReceipt(kit,plan,accepted,now),{action:"counts_match"});
  assert.equal(reviewReceipt(kit,plan,forecast,now).action,"review");
  assert.equal(reviewValidation(kit,plan,accepted,now).action,"review");
  const replay={...forecast,validationBasis:"receipt",currentSchemaVersion:4};
  assert.deepEqual(reviewValidation(kit,plan,replay,now),{action:"check_status"});
  for(const change of [{currentSchemaVersion:4},{validationBasis:null},{status:"rejected"}])
    assert.equal(reviewValidation(kit,plan,{...forecast,...change},now).action,"review");
  assert.equal(reviewValidation(kit,plan,undefined,now).action,"review");
  assert.equal(reviewReceipt(kit,plan,undefined,now).action,"review");
});

test("the handoff stops on a mismatched scope, run manifest, identity or count",()=>{
  for(const change of [{projectId:"other"},{datasetId:"other"},{batchId:randomUUID()},{schemaVersion:4},
    {distinctKeys:28},{sourceRows:1001,distinctKeys:1001},{inserts:-1},{updates:25.5}]){
    assert.equal(reviewValidation(kit,{...plan,...change},forecast,now).action,"review");
    assert.equal(reviewReceipt(kit,{...plan,...change},accepted,now).action,"review");
  }
  for(const change of [{actor:"previous"},{inputCountKnown:false},{unchanged:0},{rejected:1},{updated:24,unchanged:4}]){
    assert.equal(reviewValidation(kit,plan,{...forecast,...change},now).action,"review");
    assert.equal(reviewReceipt(kit,plan,{...accepted,...change},now).action,"review");
  }
  assert.equal(reviewValidation(kit,plan,forecast,Date.parse(kit.expires)).action,"review");
  assert.equal(reviewValidation({...kit,grantId:undefined},plan,forecast,now).action,"review");
});

test("append requires REST and the change limit does not count unchanged rows",()=>{
  const append={...plan,mode:"append",inserts:30,updates:0};
  const allNew={...forecast,inserted:30,updated:0,unchanged:0};
  assert.equal(reviewValidation(kit,append,allNew,now).action,"review");
  assert.equal(reviewValidation(kit,{...append,transport:"rest"},allNew,now).action,"submit");
  assert.equal(reviewValidation(kit,{...plan,updates:26},{...forecast,updated:26,unchanged:2},now).action,"review");
});
