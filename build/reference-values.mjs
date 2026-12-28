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
export function reference(project,longRange,slot,rotation=0){
  const key=[project,longRange,slot,rotation].join("/");
  if(cache.has(key))return cache.get(key);
  const buckets=new Map();
  for(let n=longRange?0:days-90;n<days;n++){
    const bucket=slot===0?"Total":longRange?date(n).slice(0,7)+"-01":date(n);
    buckets.set(bucket,(buckets.get(bucket)??0)+dayTotal(project,(slot+rotation)%15,n));
  }
  const result=[...buckets];
  cache.set(key,result);
  return result;
}

export function checkReadings(actual,project,longRange,slot){
  assert.deepEqual(actual,reference(project,longRange,slot),"Unexpected series or date for widget "+slot);
}

// Keep full civil month bounds. The table shows both ends, unlike the API's bucket key.
export function checkDisplayed(actual,project,board,slot){
  const expected=reference(project,board%2,slot,Math.floor(board/2)).map(([date,value])=>{
    if(!slot||!(board%2))return [date,value];
    const end=new Date(date);
    end.setUTCMonth(end.getUTCMonth()+1,0);
    return [date+" – "+end.toISOString().slice(0,10),value];
  });
  assert.deepEqual(actual,expected,"Unexpected displayed reading for widget "+slot);
}

export function checkTotal(text,expected){
  assert.equal(text.trim().replace(/\s+/g," "),expected.toLocaleString("en-US")+" events");
}

export function intersections(navigations,imports,backups){
  const count=fn=>navigations.filter(fn).length;
  const overlaps=(...spans)=>Math.max(...spans.map(s=>s.start))<Math.min(...spans.map(s=>s.end));
  const both=(n,same)=>imports.some(i=>(!same||i.project===n.project)&&
    backups.some(b=>(!same||b.project===n.project)&&overlaps(n,i,b)));
  return {
    imports:count(n=>imports.some(i=>overlaps(n,i))),
    backupWorkers:count(n=>backups.some(b=>overlaps(n,b))),
    both:count(n=>both(n,false)),
    sameProjectImports:count(n=>imports.some(i=>n.project===i.project&&overlaps(n,i))),
    sameProjectBackup:count(n=>backups.some(b=>n.project===b.project&&overlaps(n,b))),
    sameProjectBoth:count(n=>both(n,true))
  };
}

export function assessment(load,limit,data,plots,errors,overlaps,opens){
  // Require a complete ten-reader wave's worth of overlapping opens across three trials.
  const minimum=Math.min(10,opens);
  const achieved=load==="idle"?opens:overlaps[load==="backup"?"backupWorkers":load];
  const coverage=achieved>=minimum;
  const dataPass=data<=limit,plotsPass=plots<=limit;
  return {dataPass,plotsPass,coverage,withinLimit:dataPass&&plotsPass&&errors===0,
    outcome:errors||!dataPass||!plotsPass?"fail":coverage?"pass":"inconclusive"};
}
