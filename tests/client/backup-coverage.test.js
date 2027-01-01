import test from "node:test";
import assert from "node:assert/strict";
import {localBackup,recoveryCoverage} from "../../client/backup-coverage.js";

const point={operation:"backup",stage:"complete",eligible:true,expires_at:"2028-04-20T14:00:00Z",
  last_verified_at:"2028-03-22T11:00:00Z",verified_at:"2028-03-22T11:00:00Z",
  result:{cutoff:"2028-03-21T11:00:00Z",counts:{observations:42,dashboards:2}}};
const now=Date.parse("2028-04-01T11:00:00Z");

test("an imported copy cannot replace a verified local full backup",()=>{
  const imported={...point,imported:true,project_id:"same",result:{source:"same"}};
  assert.match(recoveryCoverage(imported,now).origin,/Imported/);
  assert.equal(recoveryCoverage(imported,now).verified,true);
  for(const latest of [null,undefined,{...point,verified_at:null},{...point,expires_at:new Date(now).toISOString()}])
    assert.equal(localBackup({latest,jobs:[imported]},now),null);
  assert.equal(localBackup({latest:point,jobs:[imported]},now),point);
});

test("package coverage separates the recovery point from its last verification",()=>{
  const full=recoveryCoverage(point,now);
  assert.equal(full.rows,42);
  assert.equal(full.dashboards,2);
  assert.equal(full.last,point.last_verified_at);
  assert.equal(full.cutoff,point.result.cutoff);
  assert.equal(full.verified,true);
  assert.match(full.omissions,/Report editions, private decisions/);
  const design=recoveryCoverage({...point,operation:"configuration"},now);
  assert.match(design.omissions,/Observations/);
  assert.equal(design.rows,null);
  assert.match(design.includes,/drafts/);
  assert.equal(recoveryCoverage({operation:"verify"},now),null);
  assert.equal(recoveryCoverage({...point,result:{}},now).rows,null);
  assert.equal(recoveryCoverage({...point,result:{counts:{}}},now).rows,0);
});

test("old success never authorizes a failed, expired or unverified package",()=>{
  const failed={...point,verified_at:null,verification_failed_at:"2028-03-23T12:00:00Z"};
  const coverage=recoveryCoverage(failed,now);
  assert.equal(coverage.last,point.verified_at);
  assert.equal(coverage.state,"Verification failed");
  assert.equal(coverage.available,true);
  for(const item of [failed,{...failed,verified_at:point.verified_at},{...point,eligible:false},
    {...point,stage:"expired"},{...point,verified_at:null},{...point,expires_at:null}]){
    assert.equal(recoveryCoverage(item,now).verified,false);
  }
  assert.equal(recoveryCoverage(point,Date.parse(point.expires_at)).state,"Recovery window closed");
  assert.equal(recoveryCoverage({...point,last_verified_at:null},now).last,point.verified_at);
});
