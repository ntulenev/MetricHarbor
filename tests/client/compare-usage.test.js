import test from "node:test";
import assert from "node:assert/strict";
import {compareUsage} from "../../build/compare-usage.mjs";
import {assignment, peakReaders, ranges, scenarios} from "../../build/usage-values.mjs";

function run(timeOrigin, data = 50, plots = data) {
  const report = {usageReconciled:true, fixture:"distinct-v2", diagnostic:{profile:"usage"},
    usagePlan:{readers:peakReaders, ranges, scenarios, timeOrigin, browser:"test"},
    usageOutcomes:{pass:28, fail:0, inconclusive:0}, build:{sha256:"test"}};
  for (const mode of ["cached","bypass"]) {
    for (const scenario of scenarios) {
      const key = mode + "-" + scenario.name;
      const samples = Array.from({length:scenario.users * scenario.waves}, (_, i) => {
        const wave = Math.floor(i / scenario.users);
        const start = wave * 2000;
        const ms = key === "cached-normal" ? plots : 50;
        return {...assignment(scenario, i % scenario.users), wave, start, end:start + ms,
          data:key === "cached-normal" ? data : 50, plots:ms, seriesEnd:1};
      });
      const work = [{start:0, end:100000, project:0}];
      report[key] = {samples, imports:work, backups:work};
    }
  }
  return report;
}

test("fixed reference requires two slow opens of the same population and timing across distinct runs", () => {
  const first = run(1, 1028, 1072);
  const rows = compareUsage([first]);
  assert.equal(rows.length, 56);
  assert.equal(rows[0].status, "within tolerance");
  assert.equal(rows[1].status, "warning");
  assert.equal(rows.filter(row => row.status === "inconclusive").length, 2);
  assert.equal(compareUsage([first, run(2, 1029, 1072)])[1].status, "investigate");
  assert.ok(!compareUsage([first, run(2, 1029)]).some(row => row.status === "investigate"));
  const short = first["cached-single"].samples;
  for (const s of short) Object.assign(s, {data:150, plots:181, end:s.start + 181});
  assert.deepEqual(compareUsage([first]).slice(2,4).map(r => r.status), ["within tolerance","warning"]);
});

test("incomplete coverage stays visible and mismatched or interrupted reports cannot qualify", () => {
  const first = run(1);
  first["bypass-burst-imports"].imports = [];
  first.usageOutcomes = {pass:27, inconclusive:1, fail:0};
  assert.equal(compareUsage([first]).filter(r => r.status === "inconclusive").length, 4);
  assert.throws(() => compareUsage([first, first]), /Duplicate/);
  const second = run(2);
  second.build.sha256 = "different";
  assert.throws(() => compareUsage([first, second]), /Different builds/);
  assert.throws(() => compareUsage([{...first, usageReconciled:false}]), /Unreconciled/);
  first["cached-single"].samples.pop();
  assert.throws(() => compareUsage([first]));
});
