# MetricHarbor 2.3.0-rc.3

This candidate targets the dashboard latency misses in [2.2.0](release-2.2.md#capacity-and-recovery).
The capacity tables below describe rc.1. Rerun the release workload against the exact
published directory before using those figures to size a new deployment.

## Changes in rc.3

- Daily, weekly and monthly lines and bars use SVG paths. Grouped bars use patterns
  that match their keys. Choose **Series** to compare groups from different sets.
  Dense bars open with a range selected. All returned values remain in the table.
- Viewer preview retains the current view across breakpoints. The browser test
  compares its labels, filter scope and readings with a separate viewer after publishing.
- Dashboard checks load only referenced metric versions. Catalog and directory
  reads apply pagination before materializing results wherever access permits it.
  CSV staging retains source positions and maps requested batches on demand.
- Migration and delivery decisions check the current backup and assignee in the domain.
  Installation recovery runs against a separate PostgreSQL container. A cancellation
  test interrupts migration 020 after its backfill and verifies a clean retry.
- The [grouped chart measurements](grouped-2.3.0-rc.3.json) include stress runs on
  a shared machine. Use a separate load generator for site capacity measurements.

## Changes in rc.2

- Sparse grouped lines keep isolated observations. The key stays visible if measured
  names cannot fit at the endpoints. Low-contrast colours have a theme fallback.
  Readers and tables show partial calendar periods. Missing numeric results, zeros and empty
  chart windows have separate messages. View values remains available if the chart engine fails.
- Browser history keeps dates and filters. Card titles show filter scope. Viewer preview uses
  the published grid, and the publication dialog includes page order and default dates.
- Draft previews and publication checks share batched reads. Oversized published reads split
  into smaller windows. A detected timestamp change across a split prompts a refresh.
  Separate HTTP requests still use independent database snapshots.
- CSV parsing and mapping yield to browser input. Cancellation before validation sends no rows.
  CSV and manual entry share the decimal precision and scale rules.
- Field labels use the dataset validation rule before saving. Run the
  [read-only preflight](../src/Persistence/Operations/check-field-labels.sql) before upgrading.
  The [deployment guide](deployment.md) covers existing labels and migration timeouts.
  A local rehearsal from schema 019 with 3,288,000 synthetic observations completed in
  80.8 seconds and produced 493,200 summaries. Allow time for the size and load of your installation.
- The server checks digests before marking assets immutable. The
  [candidate checks](implementation.md) compare published files across clean builds.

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

### Grouped dashboard diagnostic for rc.2

The [grouped test](../tests/grouped.mjs) opens a shared dashboard in ten Chromium
contexts, with one warm-up and 60 measured navigations. A 90-day selection has 20 sites
and 12 regions. It verifies site and date values against the fixture, including sales
and orders, then checks the KPI, all seven plots and network request count on each open.

On a shared development machine the initial p95 was 5,682 ms to data and 8,308 ms
to plots. After reusing the reading index and starting the renderer import earlier,
another run measured 3,523 ms and 6,629 ms. CPU use was already 93% and 90% respectively
before the two runs. Both missed the 2,000 ms target.

A third run with 62% CPU use at the start measured **1,363 ms to data and 2,154 ms to plots**
at p95. All 60 data reads finished within two seconds. Sixteen rendered opens exceeded
that limit. The grouped rendering target remains open. Use an idle reference host for
a controlled comparison. Across the three runs, the three-year daily selection returned 106,313 points
through one rejected request and two successful four-widget requests.

## Capacity results

The following results and reports are from rc.1.

**All 16 conditions met the original p95 limits in the 480-open test.** The slowest
90-day condition reached 1,331 ms against 2,000 ms. The slowest three-year condition
reached 1,801 ms against 5,000 ms. The [sanitized report](capacity-2.3.0-rc.1.json)
contains timings for every open, SQL command counts, long tasks and runtime samples.
The [2.2.0 run](release-2.2.md#capacity-and-recovery) passed five of the same sixteen
conditions. That run overlapped other suites, while the candidate ran on its own.
Resource contention and randomized order prevent isolating the effect of any one change.

The seed and timed run used the same published directory. The assembly SHA-256 matched
between the seed at `49cd0d1` and measurement at `a8094d3`. The latter changed test
instrumentation and documentation only. This was a Windows workstation with 12 logical
processors running PostgreSQL 17.12 in Docker, a .NET host with processor count four and
ten Chromium contexts. The first run used three waves per condition, or 30 timed opens,
excluding warm-up. It ran with caching enabled first.

**The [extended run](capacity-2.3.0-rc.1-extended.json) also passed all 16 conditions.**
This second run started with caching disabled and used nine waves per condition.
Among its 1,440 timed opens, the worst condition reached 1,216 ms p95 over 90 days
and 1,207 ms p95 over three years. Both runs completed with all expected values. The browser reported one combined
series request per open. Every open checked the KPI and all seven charts. No request
failed. The browser, REST and MCP agreed after corrections. The final raw and daily
ledgers agreed on 3,288,001 observations and a sum of 34,524,001.

Times below are milliseconds. Only the last column uses the extended run. Data marks receipt by the last widget, series measures its
combined request and app measures that request on the server. Page ends two frames after
rendering. Each percentile is computed independently. CPU is average host-wide utilization
during the waves and their value checks, including other applications.

| Cache | Range | Activity | Page p50 | Data p95 | Series p95 | App p95 | Page p95 | CPU | Extended page p95 |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Off | 90 days | Idle | 833 | 1017 | 610 | 576 | 1110 | 96.6% | 1166 |
| Off | 90 days | Imports | 763 | 900 | 442 | 405 | 1009 | 96.5% | 961 |
| Off | 90 days | Backup | 805 | 853 | 388 | 326 | 956 | 97.3% | 1083 |
| Off | 90 days | Imports + backup | 971 | 1198 | 691 | 634 | 1331 | 98% | 1103 |
| Off | 3 years | Idle | 952 | 1023 | 513 | 370 | 1122 | 95.3% | 1018 |
| Off | 3 years | Imports | 752 | 745 | 511 | 369 | 863 | 96.7% | 1034 |
| Off | 3 years | Backup | 1600 | 1664 | 893 | 794 | 1801 | 99.4% | 1084 |
| Off | 3 years | Imports + backup | 910 | 1416 | 707 | 527 | 1519 | 99.2% | 1207 |
| On | 90 days | Idle | 757 | 860 | 371 | 283 | 938 | 96.4% | 1014 |
| On | 90 days | Imports | 845 | 1048 | 438 | 299 | 1130 | 98.3% | 751 |
| On | 90 days | Backup | 742 | 881 | 545 | 401 | 1008 | 98% | 994 |
| On | 90 days | Imports + backup | 692 | 672 | 470 | 439 | 804 | 97.7% | 1216 |
| On | 3 years | Idle | 1174 | 1412 | 925 | 838 | 1634 | 98.3% | 971 |
| On | 3 years | Imports | 744 | 796 | 461 | 315 | 929 | 95.7% | 1006 |
| On | 3 years | Backup | 770 | 781 | 381 | 290 | 909 | 96.7% | 1084 |
| On | 3 years | Imports + backup | 1064 | 1237 | 606 | 477 | 1311 | 98.2% | 799 |

### Storage and ingestion

A single three-year monthly query returned 36 buckets in 1.461 ms and touched 63 shared
blocks. The reference SQL over raw observations took 24.838 ms and touched 891 blocks.
The derived table and indexes occupied 48 MiB across 150 datasets. This comparison
covers one query shape on the same restored database.

The 3,300 identified batches ingested 3,288,000 observations at 8,087 rows per second
and replayed at 122,797 rows per second. An earlier seed during concurrent checks
measured 4,189 and 65,757 rows per second respectively. These observations do not
establish a write throughput guarantee. Measure the effect of wide schemas, backfill
and repeated updates to the same bucket on the intended hardware.

### Recovery

All eight overlapping backup tasks completed in the first run. Verification of the final 328,801-row
package took 127.75 seconds. Restoring to a private project and checking 15 dashboards
and an exact reading of 210 took another 114.98 seconds. There were no post-cutoff
batches on that project. The largest of 107 simultaneous storage samples was
4,692,540,904 bytes. It includes the database, WAL, measured temporary files, backup
spool, harness files and packages. Index storage is included in the database figure.
The sampler can miss short peaks and excludes Docker's internal dump.

The extended run completed eight further backups. Its final package verified in
52.85 seconds and restored to a usable project in another 50.59 seconds. This run
also had zero batches after the final cutoff. Its peak sample was 4,674,377,622 bytes.

A separate full-installation recovery test compared the restored inventory including
the derived table, rejected incomplete and future ledgers, quarantined previous access
and checked a known result after sign-in. Rehearsals from the 2.0.0, 2.1.0 and 2.2.0
binaries each preserved the new delivery and reopened the previous database on rollback.

### Deployment limits

Run the [reference workload](operations.md) on dedicated resources and a separate
browser host before committing to a site latency objective. The workload covers one
KPI and seven timelines per dashboard. Do not extrapolate these timings to grouped
charts, filtered workloads or mixed time zones. Check the [verification runs](https://github.com/ntulenev/MetricHarbor/actions/workflows/ci.yml)
for the candidate tag. Record site-specific recovery objectives, reconciliation,
alert delivery and volume headroom independently of these synthetic restore tests.
