import test from "node:test";
import assert from "node:assert/strict";
import { canLabelLines } from "../../client/series.js";

test("label separated endpoints directly when space permits", () => {
  const a = { name: "north", data: [5, 20] };
  const b = { name: "south", data: [12, 4] };
  assert.equal(canLabelLines([a, b], 600, 320), true);
  assert.equal(canLabelLines([a, b], 350, 320), false);
  assert.equal(canLabelLines([a, b], 600, 130), false);
  assert.equal(canLabelLines([a], 600, 320), false);
});

test("use the key for long names, ties, crowded endpoints and missing observations", () => {
  const a = { name: "first", data: [2, 10] };
  for (const b of [
    { name: "second", data: [9, null] },
    { name: "second", data: [4, 10] },
    { name: "second", data: [5, 9.9] },
    { name: "long category name", data: [4, 0] },
  ]) assert.equal(canLabelLines([a, b], 540, 300), false);
});
