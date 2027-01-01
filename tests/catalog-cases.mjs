import assert from "node:assert/strict";

export const retained=200;
const pageSize=20;

// Keep these cases independent of the dashboard baseline and the routine regression runner.
export function catalogCases(id){
  return [
    {name:"full",limit:retained,cursor:0,total:retained},
    {name:"first",limit:pageSize,cursor:0,total:retained},
    {name:"last",limit:pageSize,cursor:retained-pageSize,total:retained},
    {name:"exact",limit:pageSize,cursor:0,total:1,q:id},
    {name:"absent",limit:pageSize,cursor:0,total:0,q:"missing-edition"}
  ];
}

export function checkCatalog({limit,cursor,total,q},result,expected){
  assert.equal(result.total,total);
  assert.equal(result.cursor,cursor);
  assert.equal(result.items.length,Math.min(limit,total-cursor));
  assert.equal(result.nextCursor??null,cursor+limit<total?cursor+limit:null);
  assert.ok(result.inventory);
  const ids=result.items.map(item=>{
    assert.equal(item.status,"published");
    for(const key of ["readings","selection","definition","reason"])assert.ok(!(key in item));
    assert.ok(item.id);
    return item.id;
  });
  assert.equal(new Set(ids).size,ids.length);
  if(total===1)assert.deepEqual(ids,[q]);
  if(total===retained&&expected)assert.deepEqual(ids,expected.slice(cursor,cursor+limit));
  return ids;
}

export function summarizeCatalog(samples){
  assert.ok(samples.length>0);
  const times=samples.map(sample=>sample.ms).sort((a,b)=>a-b);
  assert.ok(times.every(value=>Number.isFinite(value)&&value>=0));
  const nearest=percentile=>times[Math.ceil(times.length*percentile)-1];
  return {requests:times.length,p50Ms:nearest(0.5),p95Ms:nearest(0.95),
    maxDecodedBytes:Math.max(...samples.map(sample=>sample.bytes))};
}
