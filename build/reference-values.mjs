import assert from "node:assert/strict";

// Assign disjoint source ranges and vary the daily total by date. One day's sum has a closed form.
const lanes=20;
const days=1096;
const date=i=>new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10);
export const quantity=(project,dataset,day,lane)=>1+lane+day+1200*(dataset+15*project);
export const dayTotal=(project,dataset,day)=>210+lanes*(day+1200*(dataset+15*project));
const records=150*days*lanes;
const total=150*days*210+records*((days-1)/2+1200*149/2);
export const expectedLedger=(extra=0)=>(records+extra)+"|"+(total+extra);

const cache=new Map();
export function reference(project,longRange,slot){
  const key=[project,longRange,slot].join("/");
  if(cache.has(key))return cache.get(key);
  const buckets=new Map();
  for(let n=longRange?0:days-90;n<days;n++){
    const bucket=slot===0?"Total":longRange?date(n).slice(0,7)+"-01":date(n);
    buckets.set(bucket,(buckets.get(bucket)??0)+dayTotal(project,slot,n));
  }
  const result=[...buckets];
  cache.set(key,result);
  return result;
}

export function checkReadings(actual,project,longRange,slot){
  assert.deepEqual(actual,reference(project,longRange,slot),"Unexpected series or date for widget "+slot);
}
