import test from "node:test";
import assert from "node:assert/strict";
import { chartData, groupLabel } from "../../client/series.js";
import { measurement } from "../../client/measurement.js";
test("decimal input is checked before Number conversion", () => {
  for (const bad of ["1.0000000000000000001", "1e-13", "1e15", "1e900", "NaN"])
    assert.throws(() => measurement(bad));
  for (const good of ["-1.23", "1.2000e-5", "1e-12", "999999999999999"])
    assert.equal(measurement(good), Number(good));
});
test("partial weeks start Monday and category labels remain distinct", () => {
  const view = chartData(
    {
      from: "2028-02-29",
      to: "2028-03-16",
      interval: "week",
      unit: "orders",
      points: [
        { date: "2028-02-28", value: 5 },
        { date: "2028-03-13", value: 8 },
      ],
    },
    { type: "line" },
  );
  assert.deepEqual(view.labels, ["2028-02-28", "2028-03-06", "2028-03-13"]);
  assert.deepEqual(view.series[0].data, [5, null, 8]);
  assert.equal(
    new Set([null, "", "(Empty)", "(Missing)", " "].map(groupLabel)).size,
    5,
  );
});
test("missing civil hours are gaps and long ranges never silently truncate", () => {
  const data = {
    from: "2028-03-26",
    to: "2028-03-27",
    interval: "hour",
    unit: "orders",
    points: [{ date: "2028-03-26 03:00", value: 0 }],
  };
  assert.deepEqual(
    chartData(data, { type: "line" }).series[0].data.slice(0, 4),
    [null, null, null, 0],
  );
  assert.equal(chartData({ ...data, to: "2029-03-26" }, {type:"line"}).labels.length,8760);
  assert.throws(
    () => chartData({ ...data, to: "2032-03-26" }, { type: "line" }),
    /shorter/,
  );
});

test("the last numeric bucket includes signed values and zero but skips later nulls",()=>{
  const data={from:"2028-02-01",to:"2028-03-01",interval:"day",unit:"events",points:[
    {date:"2028-02-28",value:0,group:"A"},{date:"2028-02-29",value:null,group:"A"},
    {date:"2028-02-11",value:-1,group:"B"},{date:"2028-02-10",value:null,group:"C"}]};
  const model=chartData(data,{type:"bar",groupBy:"service"});
  assert.deepEqual(model.series.map(s=>s.lastObservation()),[27,10,-1]);
});
