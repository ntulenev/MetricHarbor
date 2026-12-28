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
    const metadata=root+"/MetricHarbor.staticwebassets.endpoints.json";
    const write=(time,tag)=>writeFileSync(metadata,JSON.stringify({Endpoints:[{ResponseHeaders:[
      {Name:"Last-Modified",Value:time},{Name:"ETag",Value:tag}
    ]}]}));
    write(new Date(0).toUTCString(),"original");
    const baseline=publishManifest(root);
    write(new Date(10000).toUTCString(),"original");
    const later=publishManifest(root);
    assert.notEqual(baseline.sha256,later.sha256);
    assert.equal(baseline.comparisonSha256,later.comparisonSha256);
    write(new Date(10000).toUTCString(),"changed");
    assert.notEqual(baseline.comparisonSha256,publishManifest(root).comparisonSha256);
  }finally{rmSync(root,{recursive:true,force:true});}
});
