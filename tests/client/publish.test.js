import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdirSync,mkdtempSync,writeFileSync,rmSync} from "node:fs";
import {publishManifest} from "../../build/publish-manifest.mjs";

test("the release identity covers nested browser assets and dependencies even when the host is unchanged",()=>{
  const scratch="src/Host.Tests/bin/TestRuns";
  mkdirSync(scratch,{recursive:true});
  const root=mkdtempSync(scratch+"/manifest-");
  try{
    mkdirSync(root+"/wwwroot");
    writeFileSync(root+"/MetricHarbor.dll","host");
    writeFileSync(root+"/Logic.dll","logic");
    writeFileSync(root+"/wwwroot/chart-engine.js","renderer");
    const first=publishManifest(root);
    assert.deepEqual(first,publishManifest(root));
    assert.equal(first.files.length,3);
    writeFileSync(root+"/wwwroot/chart-engine.js","renderer 2");
    const second=publishManifest(root);
    assert.notEqual(first.sha256,second.sha256);
    writeFileSync(root+"/Logic.dll","logic 2");
    assert.notEqual(second.sha256,publishManifest(root).sha256);
  }finally{rmSync(root,{recursive:true,force:true});}
});
