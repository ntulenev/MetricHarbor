import test from "node:test";
import assert from "node:assert/strict";
import {eventSpans,eventBands,eventCaption,periodEvents} from "../../client/event-range.js";

const data={interval:"day",from:"2028-02-28",to:"2028-03-03"};
const labels=["2028-02-29","2028-03-01","2028-03-02"];
const release={from:"2028-02-29",kind:"release",title:"New queue"};

test("A delivery gap retains chart-wide explanations without inferring any named group",()=>{
  assert.deepEqual(periodEvents([release,{...release,group:"East"},{...release,from:data.to}],data,[]),[release]);
});

test("Zoom clips event ranges and ignores hidden groups without losing individual event detail",()=>{
  const notes=[{...release,through:"2028-03-04"},{...release,group:"East"},
    {...release,group:"West"},{...release,from:"2028-02-28"},{...release,from:data.to}];
  const events=eventSpans(notes,data,labels,["East"]);
  assert.deepEqual(events.map(x=>[x.first,x.last]),[[0,0],[0,2]]);
  assert.deepEqual(eventBands(events),[{first:0,last:2}]);
  assert.match(eventCaption(events[0].note),/East/);
  assert.deepEqual(eventSpans(notes,{...data,interval:"total"},labels,["East"]),[]);
});

test("Hourly events distinguish a midnight point from a day, weeks and months respect partial periods",()=>{
  const hours=["2028-02-29 00:00","2028-02-29 01:00"];
  const events=eventSpans([release,{...release,hour:0},{...release,hour:2}],{...data,interval:"hour"},hours,[]);
  assert.deepEqual(events.map(x=>x.last),[0,1]);
  assert.match(eventCaption(events[0].note),/00:00/);
  const clipped=[release,{...release,from:"2028-02-28"},{...release,from:"2028-03-03"}];
  for(const interval of ["week","month"]){
    const axis=interval==="week"?["2028-02-28"]:["2028-02-01","2028-03-01"];
    const spans=eventSpans(clipped,{...data,interval,from:"2028-02-29"},axis,[]);
    assert.deepEqual(spans,[{first:0,last:0,note:release}]);
  }
});
