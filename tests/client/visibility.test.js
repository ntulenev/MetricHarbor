import test from "node:test";
import assert from "node:assert/strict";
import {visibleRequest,panelWidgets} from "../../client/visibility.js";

test("the selected tab shares a stable position without mutating draft placements",()=>{
  const a={id:"a",layout:{x:1,y:0},tab:"First"},b={id:"b",layout:{x:2,y:6},tab:"Other"};
  const s={panel:{defaultTab:"Other"},widgets:[a,b]};
  assert.deepEqual(panelWidgets(s,"stale"),[{...b,layout:a.layout}]);
  assert.deepEqual(panelWidgets(s,"a"),[a]);
  assert.equal(b.layout.y,6);
});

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
