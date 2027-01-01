import {spawnSync} from "node:child_process";
import {protectTestRun} from "./test-activity.mjs";

// Regression checks use the Debug host built by the solution test run.
const env={...process.env};
delete env.HARBOR_DLL;

function run(command,...args){
  const result=spawnSync(command,args,{stdio:"inherit",env});
  if(result.error)throw result.error;
  if(result.status!==0)process.exit(result.status??1);
}

const start=performance.now();
protectTestRun();
run("dotnet","test","src/MetricHarbor.slnx");
run(process.execPath,"--test","tests/client/*.test.js");
run(process.execPath,"tests/demo.mjs");
run(process.execPath,"tests/quality.mjs");
run(process.execPath,"tests/reports.mjs");
run(process.execPath,"tests/proposals.mjs");
console.log("Unit and integration checks passed in",Math.round((performance.now()-start)/1000),"seconds.");
