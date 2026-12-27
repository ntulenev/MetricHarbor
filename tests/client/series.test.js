import test from "node:test";
import assert from "node:assert/strict";
import { chartData, format } from "../../client/series.js";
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
