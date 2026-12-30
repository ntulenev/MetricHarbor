import test from "node:test";
import assert from "node:assert/strict";
import {visibleRequest} from "../../client/visibility.js";

test("hidden rows leave gaps in publication offsets, including paired axes",async()=>{
  const all=["a","b","c","d","e","f"].map(id=>({id}));
  const calls=[];
  const read=visibleRequest(all,[all[1],all[3],all[4]],async(start,n)=>{
    calls.push([start,n]);return Object.fromEntries(all.slice(start,start+n).map(w=>[w.id,true]));
  });
  assert.deepEqual(await read(0),{b:true,d:true,e:true});
  assert.deepEqual(calls,[[1,1],[3,2]]);
  assert.deepEqual(await read(1,1),{d:true});
});
