import {test} from "node:test";
import assert from "node:assert/strict";
import {monitored,relevant,watchMarkers} from "../../client/alert-markers.js";
import {eventSpans} from "../../client/event-range.js";

test("dashboard alerts respect version pins, retain authored events and clip to chart dates",()=>{
  const slot={metricId:"daily",metricVersion:2,annotations:[{from:"2028-03-01",title:"Note"}]};
  const change={metric:"daily",version:2,kind:"raised",day:"2028-02-29",severity:"warning"};
  const markers=[change,{...change,kind:"active"},{...change,version:1},{...change,metric:"private"}];
  assert.equal(relevant(markers,[slot,slot]).length,2);
  const widget=monitored(slot,markers);
  assert.equal(widget.incidents.length,1);
  assert.equal(slot.annotations.length,1);
  assert.equal(widget.annotations.length,2);
  const spans=eventSpans(widget.annotations,{from:"2028-02-01",to:"2028-03-01",interval:"month"},["2028-02-01"],[]);
  assert.equal(spans.length,1);
  assert.equal(spans[0].note.kind,"Alert");
  assert.equal(monitored(slot,[]),slot);
});

test("late alerts stay independent, failed context degrades and revoked access blocks",async()=>{
  const results=[],denied=[];
  const controller=new AbortController();
  const read=request=>watchMarkers(request,controller.signal,v=>results.push(v),e=>denied.push(e.status));
  const pending=Promise.withResolvers();
  const wait=read(()=>pending.promise);
  assert.deepEqual(results,[]);
  await read(()=>Promise.reject({status:503}));
  await read(()=>Promise.reject({status:403}));
  await read(()=>Promise.reject({status:401}));
  assert.deepEqual(results,[null]);
  assert.deepEqual(denied,[403,401]);
  await read(()=>Promise.resolve([{kind:"active"}]));
  controller.abort();
  pending.resolve([{kind:"raised"}]);
  await wait;
  assert.deepEqual(results,[null,[{kind:"active"}]]);
});
