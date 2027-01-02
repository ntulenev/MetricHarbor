import test from "node:test";
import {createServer} from "node:http";
import {once} from "node:events";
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

test("a local lead receiver accepts one safe notice per dataset and run after a transient failure",async()=>{
  const kit=writerContract({id:"project",slug:"sample"},
    {profile:"writer",datasets:["one","two"],expires:"2030-01-01"},
    ["one","two"].map(id=>({id,fields:[],version:1})),"https://example.invalid",0);
  const failure={datasetId:"one",schemaVersion:1,runId:randomUUID(),batchId:randomUUID(),sourceRows:26,
    distinctKeys:26,code:"invalid_field_type",rows:["private"],token:"private"};
  const accepted=new Map(),received=[];
  const server=createServer(async(req,res)=>{
    let body="";
    for await(const part of req)body+=part;
    received.push(body);
    if(received.length===1){res.writeHead(503).end();return;}
    const notice=JSON.parse(body);
    if(!accepted.has(notice.key))accepted.set(notice.key,notice);
    res.writeHead(204).end();
  });
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  try{
    const deliver=async entry=>(await fetch("http://127.0.0.1:"+server.address().port,{
      method:"POST",body:JSON.stringify(validationNotice(kit,entry))
    })).status;
    assert.equal(await deliver(failure),503);
    assert.equal(await deliver(failure),204);
    assert.equal(await deliver({...failure,batchId:randomUUID()}),204);
    assert.equal(accepted.size,1);
    assert.equal(await deliver({...failure,datasetId:"two"}),204);
    assert.equal(await deliver({...failure,runId:randomUUID()}),204);
    assert.equal(accepted.size,3);
    assert.equal(received[0],received[1]);
    assert.doesNotMatch(received.join(""),/private|token|observedAt/);
    for(const {report,manualReview} of accepted.values())
      assert.equal(manualReview,"https://example.invalid/sample/deliveries/"+report.datasetId);
  }finally{
    await new Promise(resolve=>server.close(resolve));
  }
});
