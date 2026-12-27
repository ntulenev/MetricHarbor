import { readFileSync } from "node:fs";

// Feed one aggregate five-minute window. Never pass requests, arguments or identities.
export function alerts(window) {
  const limits = [
    [
      "migrationFailures",
      1,
      "Inspect the migration job before restarting the portal.",
    ],
    ["unreadyMinutes", 2, "Check database connectivity and schema history."],
    ["errorPercent", 1, "Group server errors by route and trace."],
    ["page90P95Ms", 2001, "Inspect recent page timing, waits and query plans."],
    [
      "page36MonthsP95Ms",
      5001,
      "Inspect monthly aggregation plans and storage.",
    ],
    ["volumePercent", 75, "Check WAL, indexes and volume growth."],
    ["backupAgeHours", 24, "Escalate a missed backup and verify recovery."],
    ["poolP95Ms", 250, "Inspect connection saturation and long transactions."],
    ["lockP95Ms", 500, "Inspect writer contention and batch size."],
  ];
  for (const [field] of limits) {
    if (!Number.isFinite(window[field]) || window[field] < 0)
      throw Error("Missing or invalid " + field);
  }
  return limits
    .filter(([field, threshold]) => window[field] >= threshold)
    .map(([field, threshold, action]) => ({
      field,
      value: window[field],
      threshold,
      action,
    }));
}

if (import.meta.main) {
  const problems = alerts(JSON.parse(readFileSync(0, "utf8")));
  console.log(JSON.stringify(problems));
  process.exitCode = problems.length ? 1 : 0;
}
