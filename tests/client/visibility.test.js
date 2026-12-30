import test from "node:test";
import assert from "node:assert/strict";
import {exportWidgets,visibleRequest,panelWidgets} from "../../client/visibility.js";
import {visibleReadings} from "../../client/page-query.js";

test("switching tabs reads newly shown slots and refreshes peers on source changes",async()=>{
  const slots=[{id:"a"},{id:"b"}],requests=[];
  const controller=new AbortController();
  const read=previous=>visibleReadings(slots,previous,async batch=>{
    requests.push(batch.map(w=>w.id));
    return Object.fromEntries(batch.map(w=>[w.id,{generation:2}]));
  },()=>"shared",controller.signal);
  const data=await read({a:{generation:2},c:{generation:2}});
  assert.deepEqual(data,{a:{generation:2},b:{generation:2}});
  assert.deepEqual(requests,[["b"]]);
  assert.deepEqual(await read({a:{generation:1},b:{failure:true}}),data);
  assert.deepEqual(requests,[["b"],["b"],["a","b"]]);
  controller.abort();
  assert.deepEqual(await read(data),{});
});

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

test("report exports preserve year boundaries even when including tabs and records",()=>{
  const visible=[{id:"selected"}],alternates=[...visible,{id:"other"}];
  const sections=[{year:2028,widgets:alternates},{visibility:"records",widgets:[{id:"rows"}]},
    {year:2029,widgets:[{id:"later"}]}];
  assert.deepEqual(exportWidgets(sections,2028,visible,false),visible);
  assert.deepEqual(exportWidgets(sections,2028,visible,true),[...alternates,{id:"rows"}]);
});
