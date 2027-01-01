import test from "node:test";
import assert from "node:assert/strict";
import {catalogCases,checkCatalog,summarizeCatalog} from "../catalog-cases.mjs";

test("Catalog evidence rejects stale pages, wrong matches and leaked reading data",()=>{
  const [full,first,last,exact,absent]=catalogCases("report-90");
  const items=Array.from({length:200},(_,i)=>({id:"report-"+i,status:"published"}));
  const result={total:200,cursor:0,inventory:"snapshot",items};
  const ids=checkCatalog(full,result);
  const slice={...result,items:items.slice(0,20),nextCursor:20};
  checkCatalog(first,slice,ids);
  checkCatalog(last,{...result,cursor:180,items:items.slice(180)},ids);
  checkCatalog(absent,{...result,total:0,items:[]});
  assert.throws(()=>checkCatalog(last,{...slice,cursor:180,nextCursor:null},ids));
  assert.throws(()=>checkCatalog(full,{...result,items:items.map(()=>items[0])}));
  const single={...result,total:1,items:[items[90]]};
  checkCatalog(exact,single);
  assert.throws(()=>checkCatalog(exact,{...single,items:[items[0]]}));
  assert.throws(()=>checkCatalog(exact,{...single,items:[{...items[90],readings:[]}]}));
});

test("Catalog summary reports nearest ranks and rejects missing or invalid samples",()=>{
  const samples=Array.from({length:20},(_,i)=>({ms:20-i,bytes:100+i}));
  assert.deepEqual(summarizeCatalog(samples),{requests:20,p50Ms:10,p95Ms:19,maxDecodedBytes:119});
  assert.throws(()=>summarizeCatalog([]));
  assert.throws(()=>summarizeCatalog([{ms:NaN,bytes:0}]));
});
