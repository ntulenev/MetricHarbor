import assert from "node:assert/strict";
import {assessment, dayTotal, intersections} from "./reference-values.mjs";

export const peakReaders = 25;
export const ranges = {
  quarter: {from:"2026-01-01", to:"2026-04-01", board:0, limit:2000},
  history: {from:"2027-01-01", to:"2029-01-01", board:1, limit:5000}
};

const waves = 3;
const spreadMs = 5000;
const loads = ["idle", "imports", "backup", "both", "sameProjectBoth"];
export const scenarios = [
  {name:"normal", users:10, waves, spread:0, load:"idle"},
  {name:"single", users:1, waves:30, spread:0, load:"idle"},
  ...[0, spreadMs].flatMap(spread => loads.map(load => ({
    name:(spread ? "staggered-" : "burst-") + load, users:peakReaders, waves, spread, load
  }))),
  // Twenty separate waves give the historical reader its own nearest-rank p95.
  {name:"mixed", users:peakReaders, waves:20, spread:0, load:"idle"}
];

// An optional coverage repeat uses an existing quarter workload without changing
// the normal matrix, its ordering, or its minimum number of concurrent operations.
export function workloadCases(args) {
  const extra = args.filter(arg => arg.startsWith("--also="));
  assert.ok(extra.length <= 1, "Supply at most one staggered workload");
  if (extra.length) {
    assert.ok(args.includes("--workload-review"), "Extra workload requires --workload-review");
    const name = extra[0].slice("--also=".length);
    assert.ok(scenarios.some(s => s.name === name && s.spread > 0), "Unknown staggered workload");
    return scenarios.filter(s => s.name.startsWith("burst-") || s.name === name);
  }
  return scenarios.filter(s => s.name.startsWith("burst-"));
}

export function comparisonCases(mixedOnly, sameUi = false) {
  const selected = mixedOnly ? ["mixed"] : ["normal", "burst-idle", "staggered-idle", "single"];
  if (sameUi && !mixedOnly) selected.push("mixed");
  return scenarios.filter(s => selected.includes(s.name));
}

export function assignment(scenario, slot) {
  assert.ok(Number.isInteger(slot) && slot >= 0 && slot < scenario.users);
  const history = scenario.name === "single" || (scenario.name === "mixed" && slot === peakReaders - 1);
  return {slot, range:history ? "history" : "quarter",
    project:scenario.load === "sameProjectBoth" ? 0 : slot % 10,
    delay:Math.round(scenario.spread * slot / Math.max(1, scenario.users - 1))};
}

// Derive rendered labels and sums directly from the synthetic daily observations.
// The dashboard end is exclusive and monthly table labels include the last civil day.
const values = new Map();
export function readings(project, range, widget) {
  const key = [project, range, widget].join("/");
  if (!values.has(key)) {
    const {from, to} = ranges[range];
    const dayMs = 86400000;
    const result = new Map();
    for (let time = Date.parse(from); time < Date.parse(to); time += dayMs) {
      const day = (time - Date.UTC(2026, 0, 1)) / dayMs;
      const date = new Date(time);
      let label = date.toISOString().slice(0, 10);
      if (!widget) label = "Total";
      else if (range === "history") {
        date.setUTCMonth(date.getUTCMonth() + 1, 0);
        label = label.slice(0, 7) + "-01 – " + date.toISOString().slice(0, 10);
      }
      result.set(label, (result.get(label) ?? 0) + dayTotal(project, widget, day));
    }
    values.set(key, [...result]);
  }
  return values.get(key);
}

export function peakOverlap(samples) {
  const edges = samples.flatMap(s => [[s.start, 1], [s.end, -1]]);
  // An open ending at the start of the next one is no longer active.
  edges.sort(([a,x],[b,y]) => a - b || x - y);
  let active = 0, peak = 0;
  for (const [, delta] of edges) peak = Math.max(peak, active += delta);
  return peak;
}

export function summarize(scenario, samples, imports, backups, quantiles) {
  assert.equal(samples.length, scenario.users * scenario.waves);
  const peaks = [];
  for (let wave = 0; wave < scenario.waves; wave++) {
    const batch = samples.filter(s => s.wave === wave).sort((a,b) => a.slot - b.slot);
    assert.equal(batch.length, scenario.users);
    for (const [slot, s] of batch.entries()) {
      const target = assignment(scenario, slot);
      assert.equal(s.slot, slot);
      assert.equal(s.range, target.range);
      assert.equal(s.project, target.project);
      assert.ok([s.start, s.end, s.data, s.plots, s.seriesEnd].every(Number.isFinite));
      assert.ok(s.seriesEnd > 0 && s.data >= s.seriesEnd && s.plots >= s.data);
      assert.ok(Math.abs(s.end - s.start - s.plots) < 1);
    }
    peaks.push(peakOverlap(batch));
  }
  const metrics = {};
  for (const [range, {limit}] of Object.entries(ranges)) {
    const opens = samples.filter(s => s.range === range);
    if (!opens.length) continue;
    const data = quantiles(opens.map(s => s.data));
    const plots = quantiles(opens.map(s => s.plots));
    const overlaps = intersections(opens, imports, backups);
    const status = assessment(scenario.load, limit, data.p95, plots.p95, 0, overlaps, opens.length);
    if (!scenario.spread && Math.max(...peaks) < scenario.users) {
      status.coverage = false;
      if (status.outcome === "pass") status.outcome = "inconclusive";
    }
    metrics[range] = {limit, data, plots, lateData:opens.filter(s => s.data > limit).length,
      latePlots:opens.filter(s => s.plots > limit).length, overlaps, ...status};
  }
  return {peaks, metrics};
}
