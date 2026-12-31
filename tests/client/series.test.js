import test from "node:test";
import assert from "node:assert/strict";
import { chartData, format, groupLabel, groupState, timeTick, readingCalendar } from "../../client/series.js";
test("leap day and zero stay distinct from gaps", () => {
  const data = chartData(
    {
      unit: "orders",
      interval: "day",
      from: "2028-02-28",
      to: "2028-03-02",
      points: [{ date: "2028-02-29", value: 0 }],
    },
    { type: "line" },
  );
  assert.deepEqual(data.series[0].data, [null, 0, null]);
  assert.equal(format(0, 2), "0.00");
  assert.equal(format(null, 2), "No value");
});

test("decimal display does not pass exact text through binary floating point", () => {
  assert.equal(format("9999999999999991", 0), "9,999,999,999,999,991");
  assert.equal(format("-9999999999999991.125", 2), "-9,999,999,999,999,991.13");
});

test("sparse histories expand only the series requested by the reader",()=>{
  const data=chartData({unit:"orders",interval:"day",from:"2020-01-01",to:"2023-01-01",
    points:Array.from({length:48},(_,i)=>({date:"2020-02-29",group:String(i),value:i}))},
    {type:"line",groupBy:"store"});
  assert.equal(data.series.length,48);
  assert.equal(data.labels.length,1096);
  assert.equal(data.series[47].data[59],47);
});

test("advanced ticks distinguish months across years and keep the hour",()=>{
  const months=readingCalendar({interval:"month",from:"2028-01-01",to:"2030-01-01"});
  assert.equal(new Set(months.map(m=>timeTick(m,"month",true))).size,24);
  assert.equal(timeTick(months[11],"month",true),"Dec 2028");
  assert.equal(timeTick(months[12],"month",true),"Jan 2029");
  assert.equal(timeTick("2029-01-01 03:00","hour",true),"2029-01-01 03:00");
  assert.equal(timeTick("2029-01-01 03:00","hour",false),"01-01 03:00");
  assert.equal(timeTick("2029-01-01","day",true),"2029-01-01");
});

test("CSV fields retain group state without treating an empty label as an ungrouped total",()=>{
  assert.equal(groupState(null,null),"Ungrouped");
  assert.equal(groupState("store",null),"Missing");
  assert.equal(groupState("store",""),"Empty");
  assert.equal(groupState("store","All"),"Value");
  assert.equal(groupLabel("All"),'"All"');
});
