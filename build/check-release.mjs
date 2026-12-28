import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {versionTag} from "../tests/version.mjs";

const git=(...args)=>execFileSync("git",args,{encoding:"utf8",windowsHide:true}).trim();
const chart=readFileSync("deploy/helm/metricharbor/Chart.yaml","utf8");
const number=versionTag.slice(1);
for(const key of ["version","appVersion"]){
  const value=chart.match(new RegExp("^"+key+": +\"?([^\"\\s]+)\"?\\s*$","m"))?.[1];
  assert.equal(value,number,key);
}
assert.match(versionTag,/^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/);
if(process.argv.includes("--tagged")){
  assert.equal(git("branch","--show-current"),"main");
  assert.equal(git("rev-parse","HEAD"),git("rev-parse",versionTag+"^{}"));
  assert.equal(git("status","--porcelain"),"");
}
console.log("Verified",versionTag,git("rev-parse","HEAD"));
