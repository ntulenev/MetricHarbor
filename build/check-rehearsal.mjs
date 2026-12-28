import {readFileSync} from "node:fs";
import {versionTag} from "../tests/version.mjs";

// Validate a site's recorded rehearsal. Never infer objectives from a synthetic run.
export function assess(record){
  const failed=[];
  const measure=name=>{
    const value=record[name];
    if(!Number.isSafeInteger(value)||value<0)throw Error("Missing or invalid "+name);
    return value;
  };
  if(record.tag!==versionTag)failed.push("tag");
  for(const name of ["objectivesApproved","inventoryMatched","freshSignIn","previousAccessDenied",
    "alertsReceived","interruptionRecovered","isolatedRestore"]){
    if(record[name]!==true)failed.push(name);
  }
  const time=measure("restoreMs"),limit=measure("targetRestoreMs");
  if(!time||!limit||time>limit)failed.push("restoreMs");
  if(measure("cutoffAgeMs")>measure("targetCutoffAgeMs"))failed.push("cutoffAgeMs");
  if(measure("batchesAfterCutoff")!==measure("batchesReconciled"))failed.push("batchesReconciled");
  const peak=measure("peakBytes"),minimum=measure("reservedBytes"),budget=measure("volumeBytes");
  if(!peak||peak+minimum>budget)failed.push("volumeBytes");
  return {failed,headroomBytes:budget-peak,restoreMarginMs:limit-time};
}

if(import.meta.main){
  const result=assess(JSON.parse(readFileSync(0,"utf8")));
  console.log(JSON.stringify(result));
  if(result.failed.length)process.exitCode=1;
}
