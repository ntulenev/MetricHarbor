# MetricHarbor 2.3.0-rc.1

This candidate targets the dashboard latency misses in [2.2.0](release-2.2.md#capacity-and-recovery).
Check the measurements below before sizing a deployment.

## Before upgrading

1. Retain the current binaries and take an independent database, package and key backup.
   Verify the backup by restoring it in isolation. Record any deliveries accepted after cutoff.
2. Allow space for daily summaries, indexes, temporary files and WAL. The number of daily
   rows depends on the number of active UTC days and numeric fields per dataset.
   A sparse or very wide dataset can have more summary rows than observations.
3. Stop portal and worker writes. The migration to schema 020 locks the observation table
   against writes while building the initial summaries. The migrator performs this work
   in a transaction. Measure the maintenance window on a representative restored copy.
4. Start the matching application and worker. Check readiness, the displayed release,
   a known unfiltered sum and a grouped result. Exercise a correction and reversal.
   Check the [recovery procedure](deployment.md) before reopening writes.
5. For rollback, restore the previous database and its matching binaries and reconcile
   outstanding receipts. Never edit the schema ledger to downgrade an installation.

## Data and rendering

The [daily summaries](../src/Persistence/Migrations/020_daily.sql) count all observations
and preserve exact numeric sums and missing values. Insert, update and delete triggers
maintain them within the writing transaction. The database serves unfiltered UTC sum and
row-count queries at daily or coarser intervals from these summaries. Grouping, filtering,
hourly requests, other calendars and other aggregation functions use the raw records.
The normal permission, publication and freshness checks still apply.

A direct dashboard link requests account, project, publication and metric metadata in
parallel. After publication is known the first series request can start. Its key includes
the page, period, filters, revision and window. Each navigation discards the previous work.
Single-series daily, weekly and monthly lines and bars use a small SVG renderer. Missing
observations break lines. Hover, touch and keyboard use the same value reader as the
grouped charts. The portal loads the fingerprinted chart engine for grouped, hourly and
category views. Deploy all assets together, including `chart-engine.js`.

## Verification

The [data](../tests/data.mjs), [workspace](../tests/workspace.mjs) and
[upgrade](../tests/upgrade.mjs) checks compare the daily table with independent
aggregations of raw observations. The [browser test](../tests/e2e/timeline.spec.js)
checks the network requests, label bounds, cursor visibility and exact readings in
desktop and phone layouts. The [measurement procedure](operations.md) describes the
synthetic dashboard workload and the required installation rehearsal.
