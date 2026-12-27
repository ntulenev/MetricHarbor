import { alerts } from "../../build/check-health.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

test("monitoring reports each actionable failure and rejects missing measurements", () => {
  const healthy = {
    migrationFailures: 0,
    unreadyMinutes: 0,
    errorPercent: 0,
    page90P95Ms: 2000,
    page36MonthsP95Ms: 5000,
    volumePercent: 50,
    backupAgeHours: 1,
    poolP95Ms: 1,
    lockP95Ms: 0,
  };
  assert.deepEqual(alerts(healthy), []);
  assert.throws(() => alerts({}), /Missing/);
  for (const field of Object.keys(healthy)) {
    assert.deepEqual(
      alerts({ ...healthy, [field]: 6000 }).map((a) => a.field),
      [field],
    );
  }
});
