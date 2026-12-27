import test from "node:test";
import assert from "node:assert/strict";
import { chartData } from "../../client/series.js";
test("missing months are visible", () => {
  const view = chartData(
    {
      from: "2028-01-01",
      to: "2028-04-01",
      interval: "month",
      unit: "orders",
      points: [
        { date: "2028-01-01", value: 5 },
        { date: "2028-03-01", value: 8 },
      ],
    },
    { type: "line" },
  );
  assert.deepEqual(view.series[0].data, [5, null, 8]);
});
test("groups are distinct from units and missing labels", () => {
  const view = chartData(
    {
      interval: "total",
      unit: "orders",
      points: [
        { group: null, value: 5 },
        { group: "orders", value: 8 },
        { group: "", value: 0 },
      ],
    },
    { type: "bar" },
  );
  assert.deepEqual(view.series[0].data, [5, 8, 0]);
  assert.equal(new Set(view.labels).size, 3);
});
