# MetricHarbor 2.3.0-rc.4

Use this candidate to test the dashboard and recovery changes on schema 020. Review the
[upgrade steps](#before-upgrading) and [operating limits](#capacity-results) before deployment.
Stable 2.3.0 remains open pending independent capacity measurements and site acceptance.

## Changes in rc.4

### Dashboards and charts

- **01 and 03 · Consistent readings.** The portal checks a source generation across
  [page windows](../client/page-query.js), including prefetched and split requests.
  It retries the page once when generations disagree and offers a refresh if writes
  continue. An invalid prepared percentile can fail independently of a valid table.
  The normal eight-widget page still uses one series request. [HTTP contract](api.md#consistent-dashboard-reads)
- **02 · Personal comparisons.** Superseded comparisons are cancelled. A late response
  cannot replace the latest selection or overwrite an edited private note.
  [Browser regression](../tests/e2e/comparison.spec.js)
- **04 and 05 · Reading sparse charts.** The initial bar range includes observations when
  available. Users can still select a genuinely empty period. The controls fit below the
  plot. Escape clears both the guide and the highlighted marks. Forced colors
  preserve the legend swatches and bar hatching.
  [Range tests](../tests/e2e/chart-regressions.spec.js) · [Cursor test](../tests/e2e/timeline.spec.js)

### Performance and access

- **06–09 · Measurement.** Each reference source has distinct values. Timed browser
  opens check the KPI, units, metric versions and every table bucket against the fixture.
  The runner records time to data and plots, browser work, database calls, pool and lock
  waits, and actual overlap with imports and backup capture. Coverage is reported separately
  from latency. [Method and thresholds](operations.md)
- **10 and 11 · Catalog and validation.** Metric and grant reads select the requested
  versions and identities. Service dashboard lists apply grant scope before pagination.
  Interactive validation can read a consistent snapshot without serializing writers.
  Applying a change still checks access and schema under the write lock. Service calls
  retain the coordination needed to record grant use. [Diagnostic](../tests/query-cost.mjs)

### Domain and recovery

- **12 and 13 · Contracts.** The domain rejects mismatched workspace operations and
  payloads before dispatch. Current delivery and migration state still participates
  in the decision under lock. Widget identifiers remain typed up to HTTP serialization.
  Existing command names and wire keys are unchanged.
- **14 · Installation recovery.** The [restore exercise](../tests/recovery.mjs) compares
  every public application table, including empty tables, and sequence values and call
  flags on an independent PostgreSQL instance. It detects a deliberately omitted schedule.
  After quarantine a staged upload cannot apply, old sharing and service access fail,
  and a correction replays with its original receipt. Undo restores 25 from 27.
- **15 · Release controls.** The [local checklist](implementation.md#local-release-checklist)
  checks the portal, package and annotated tag separately from [site acceptance](deployment.md).
  Hosted workflows remain disabled.

### Scope

Shared goals, improvement direction, threshold styling, configurable axes and legend
position, widget sorting and row caps, richer owner or category search, and retirement
of metrics with pinned consumers remain outside this candidate. Personal preferences
do not modify shared dashboard definitions.

## Previous candidates

The following change history and earlier measurements are retained for comparison.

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
Daily, weekly and monthly lines and bars use the same SVG renderer for single and
grouped series. Missing observations break lines. Hover, touch and keyboard use the same
value reader. The portal loads the fingerprinted chart engine for hourly and category views. Deploy all assets together, including `chart-engine.js`.

## Verification

The [data](../tests/data.mjs), [workspace](../tests/workspace.mjs) and
[upgrade](../tests/upgrade.mjs) checks compare the daily table with independent
aggregations of raw observations. The [browser test](../tests/e2e/timeline.spec.js)
checks the network requests, label bounds, cursor visibility and exact readings in
desktop and phone layouts. The [measurement procedure](operations.md) describes the
synthetic dashboard workload and the required installation rehearsal.

### Release checks for rc.4

Each of three clean cycles at `6401b7e` passed 56 .NET tests, 41 client tests,
15 browser tests and seven further browser tests against the staged publish.
They included build, format, type checking, access, workspace, data, demo, migration
and independent recovery. The [publish manifests](builds-2.3.0-rc.4.json) record
the raw hashes and normalize only generated Last-Modified timestamps for comparison.
The separate performance publish used the same application source. The two subsequent
test commits corrected the benchmark parser and metadata selector and added grouped
diagnostics. They changed no runtime files.

The CLI and Visual Studio analyzer controls passed. Migration entry points 005–019,
a v1.3.0 package, and binary upgrade and rollback from v2.0.0, v2.1.0 and v2.2.0
passed locally. The [gallery](../README.md#portal-screenshots) includes 36 captures.
Layout checks ran at widths from 360 to 1,680 pixels in both themes. A separate sparse
bar check included forced colors, keyboard focus and the effective layout width of
a 1,440-pixel display at 200% zoom.

The two Linux images built locally. The chart passed Helm lint and template rendering.
A disposable Kubernetes 1.34 installation passed its Helm smoke test, HTTPS sign-in,
key persistence, upgrade and rollback. Upgrade through fresh sign-in took 18.4 seconds.
Rollback through sign-in took 17.7 seconds. This used loopback port forwarding and
a fixture identity provider. Verify real ingress, storage, issuer, keys, recovery
targets and backup custody at each installation. GitHub Actions remained disabled.

### Grouped dashboard on rc.4

The [grouped test](../tests/grouped.mjs) checked one shared dashboard with 20 sites,
12 regions and 90 days. Each run used one warm-up and six measured waves. All 510
measured opens returned 22,500 orders, seven charts and a single series request.
The separate three-year view recovered from a 422 by requesting two four-widget
windows and displayed 106,313 points. [Per-open timings and diagnostics](grouped-2.3.0-rc.4.json)

| Readers | Opens | Data p50 / p95 / p99 (ms) | Plots p50 / p95 / p99 (ms) | Plots over 2 s | Single reload after peak (ms) |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 60 | 708 / 937 / 1086 | 852 / 1049 / 1169 | 0 | 221 |
| 25 | 150 | 1575 / 1925 / 1982 | 1729 / 2080 / 2110 | 24 | 350 |
| 50 | 300 | 3889 / 4924 / 5082 | 4279 / 5702 / 5835 | 284 | 208 |

The 10-reader gate passed. At 25 and 50 readers, plots exceeded the 2-second p95
target. These are exploratory loads. The response transferred 716,067 bytes at p95.
At 50 readers the browser started the series request at 3,491 ms p95. Application
time for that request reached 973 ms p95 and pool wait was 0.2 ms p95. The timing
components can overlap and their percentiles do not add. Separate the browser host
before attributing delays to a server bottleneck. A single reload after closing
the other contexts is a spot check of recovery.

### Release checks for rc.3

Three clean cycles at commit `e567433` each passed 53 .NET tests, 36 client tests,
12 browser tests and four browser tests against the published distribution. They also
passed integration, migration, demo and recovery checks. The [build digests](builds-2.3.0-rc.3.json)
match after normalizing generated Last-Modified headers. The raw hashes include those
timestamps. The capacity reports contain the full 67-file manifest for their own build.

The release tests use synthetic projects and disposable PostgreSQL databases.
The command-line and Visual Studio MSBuild controls passed. They include intentional
build failures for missing documentation, logger and configuration rules.
All 15 migration entry points from 005 through 019 passed. Recovery into a separate
PostgreSQL instance excluded changes made after the dump. A restored installation
refused the prior anonymous link and service credential. Format 1 packages from
v1.3.0 restored, and the v2.0.0, v2.1.0 and v2.2.0 binary upgrade and rollback
rehearsals passed.

Both Linux images built locally. The Helm chart passed lint and rendering. A disposable
Kubernetes 1.34 cluster passed the chart test, production-mode HTTPS sign-in with
a fixture identity provider, an upgrade, persistent-key checks and a same-schema
rollback. The Windows launcher left port forwards open during rollout. The test
continued after those isolated forwarding processes were closed. Use the actual
[kubectl executable](deployment.md) for subsequent runs. These results exclude
external ingress and a production identity provider.

The [gallery](../README.md#portal-screenshots) includes 36 regenerated screenshots.
The capture checks visited 33 states in both themes at widths from 360 to 1,680 pixels.
The browser suite separately tested chart labels, exact readings, keyboard and touch,
and compared a draft preview with the publication in a separate viewer session.

### Grouped dashboard diagnostic for rc.3

The [local measurements](grouped-2.3.0-rc.3.json) use a single shared host for the database,
server and browser contexts. There were six measured rounds after warm-up.

| Readers | Opens | Data p95 | Plots p95 | Plots over 2 s |
| ---: | ---: | ---: | ---: | ---: |
| 10 before renderer change | 60 | 1,160 ms | 1,692 ms | — |
| 10 after renderer change | 60 | 835 ms | 976 ms | 0 |
| 25 after renderer change | 150 | 2,449 ms | 2,639 ms | 42 |
| 50 after renderer change | 300 | 38,442 ms | 38,839 ms | 296 |
| 10 after catalog paging | 60 | 991 ms | 1,071 ms | 0 |
| 10 on published rc.3 | 60 | 1,245 ms | 1,381 ms | 0 |

All opens returned the expected total and seven plots. The 25- and 50-reader runs
exceeded the 10-reader objective. Measure on dedicated hardware with separate
browsers before making a capacity commitment. The final row includes the bar patterns and comparison controls.
The other rows were collected during development.

For 100,000 synthetic CSV rows, incremental retained heap and array buffers after
validation fell from 14.83 MB to 0.60 MB in separate Node processes. This excludes
the parsed source, temporary allocations and upload buffers. It measures retained
memory after garbage collection.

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
that limit. This rc.2 run missed the rendering target. Use an idle reference host for
a controlled comparison. Across the three runs, the three-year daily selection returned 106,313 points
through one rejected request and two successful four-widget requests.

## Capacity results

### Three local runs on rc.4

**All 4,320 measured opens returned the expected values.** All 16 conditions met
the p95 targets for both data and plots in all three runs. There were no errors or
late opens. The slowest 90-day p95 was 1,649 ms to plots against a 2,000 ms budget.
The slowest three-year p95 was 1,454 ms against 5,000 ms.

Read the raw timings, publish manifests, CPU use, PostgreSQL settings, storage samples
and overlap counts for [run 1](capacity-2.3.0-rc.4.json),
[run 2](capacity-2.3.0-rc.4-run2.json) and [run 3](capacity-2.3.0-rc.4-run3.json).
The same release publish and synthetic dump were used for each run. The runner at
`3010f48` used ten Chromium contexts on the application machine and PostgreSQL 17.12
in Docker, with `DOTNET_PROCESSOR_COUNT=4`. Host CPU use ranged from 90.5% to 98.6%.
Each condition had three trials of three waves of ten opens. The order varied.
Cells give p95 in milliseconds as **data ready / plots ready**. Cache refers to
the application series cache. Each scenario had a warm-up wave.

| Cache | Period | Activity | Run 1 | Run 2 | Run 3 |
| --- | --- | --- | ---: | ---: | ---: |
| Off | 90 days | idle | 665 / 765 | 770 / 880 | 795 / 864 |
| Off | 90 days | imports | 716 / 875 | 786 / 948 | 768 / 841 |
| Off | 90 days | backup | 765 / 875 | 998 / 1131 | 943 / 1097 |
| Off | 90 days | both | 1217 / 1350 | 925 / 1052 | 988 / 1105 |
| Off | 3 years | idle | 1037 / 1165 | 951 / 1166 | 724 / 843 |
| Off | 3 years | imports | 954 / 1101 | 795 / 900 | 760 / 893 |
| Off | 3 years | backup | 866 / 996 | 733 / 838 | 756 / 871 |
| Off | 3 years | both | 1029 / 1195 | 791 / 912 | 817 / 938 |
| On | 90 days | idle | 943 / 1098 | 803 / 954 | 670 / 815 |
| On | 90 days | imports | 853 / 1005 | 948 / 1081 | 602 / 770 |
| On | 90 days | backup | 1044 / 1152 | 800 / 1011 | 736 / 846 |
| On | 90 days | both | 1400 / 1649 | 851 / 995 | 829 / 946 |
| On | 3 years | idle | 1188 / 1292 | 1021 / 1150 | 684 / 798 |
| On | 3 years | imports | 1076 / 1211 | 769 / 926 | 650 / 787 |
| On | 3 years | backup | 1338 / 1454 | 813 / 959 | 725 / 845 |
| On | 3 years | both | 1176 / 1445 | 954 / 1063 | 777 / 911 |

The runner verified **57–90** qualifying overlaps per busy condition, above the
minimum of ten. Combined load required simultaneous import and backup capture during
a navigation. Only zero to two navigations in each combined condition experienced
both on the same project. This measures installation-wide contention. A sustained
same-project test is still needed. The first page after restart took 328–436 ms with
caching enabled and 309–542 ms with it disabled.

After each matrix, rotating through all 150 dashboards produced plot p95s of 944,
834 and 797 ms. Thirty opens of a single shared dashboard reached 780, 775 and
833 ms. Ten filtered raw queries per run reached 43, 39 and 42 ms. Those extra
checks used the final cache mode, off, off and on respectively. Multi-window pages,
non-UTC calendar behavior and larger grouped series have separate checks.
The measured baseline has one page per dashboard and one KPI plus seven timelines.

### Database and recovery on rc.4

- The fixture loaded 3,288,000 observations in 3,300 batches at 10,952 rows/s and
  replayed them at 92,171 rows/s while other verification work was running. Those
  rates describe setup. Replaying preserved the ledger. Following correction, reversal
  and an extra observation, independent raw and daily totals both gave 3,288,001
  observations and a sum of 295,781,904,001.
- The 36-month aggregation read 48 blocks from daily summaries and 913 from raw
  records. Execution times were 1.19–1.65 ms and 17.16–23.04 ms respectively.
  The daily relation including indexes used approximately 48 MiB.
- Each run produced eight project backups. The last package in each run verified in
  49.0–55.0 seconds. A further 47.4–50.1 seconds restored it to a new project with
  15 dashboards and a verified reading. All three excluded the post-cutoff marker.
  The highest simultaneous storage sample was 4,723,436,408 bytes. It includes
  PostgreSQL, WAL, temporary files, spool, packages and test files. Sampling can
  miss brief peaks and excludes Docker's internal dump.
- The [query diagnostic](../tests/query-cost.mjs) used 30 samples per case. With
  121 versions and 50 revoked grants, p95 was 24.37 ms for an editor, 39.41 ms for
  a service and 21.46 ms for a pinned lookup. Small-catalog results were 28.49,
  42.70 and 24.51 ms respectively. A write alone reached 50.47 ms and two concurrent
  1,000-row validations plus one write finished in 86.08 ms at p95. The small
  differences do not establish a general speedup or a bound on writer wait time.

### Before promoting to stable

These are local measurements. No independent browser generator was available.
Repeat the 16 conditions three times on fixed application and database resources
with a separate browser machine. Require both p95 thresholds in each condition,
exact values, zero errors and enough measured overlap. Include mixed pages, busy
single-project writes and restores on the intended storage. Keep deployment-specific
recovery and monitoring acceptance separate.

### Two runs on rc.3

The [first run](capacity-2.3.0-rc.3-extended.json) passed **14 of 16** latency checks.
The [repeat](capacity-2.3.0-rc.3-repeat.json) passed **16 of 16** using the same published
files, seed, thresholds and concurrency. The randomized execution order changed.
All 2,880 opens passed the KPI and chart bucket checks. Each condition had 90 opens
in three trials of 30, using ten local Chromium contexts. The first open and warm-up
are excluded. The p95 limits are 2,000 ms for 90 days and 5,000 ms for three years.

| Application cache | Period | Concurrent work | First p95 (ms) | Repeat p95 (ms) |
| --- | --- | --- | ---: | ---: |
| Off | 90 days | idle | 1760 | 1351 |
| Off | 90 days | imports | 1402 | 865 |
| Off | 90 days | backup | 2726 | 967 |
| Off | 90 days | both | 1682 | 1121 |
| Off | 3 years | idle | 2501 | 916 |
| Off | 3 years | imports | 2616 | 1048 |
| Off | 3 years | backup | 2504 | 1002 |
| Off | 3 years | both | 1869 | 1479 |
| On | 90 days | idle | 1136 | 744 |
| On | 90 days | imports | 3208 | 834 |
| On | 90 days | backup | 944 | 815 |
| On | 90 days | both | 880 | 933 |
| On | 3 years | idle | 1017 | 889 |
| On | 3 years | imports | 1212 | 948 |
| On | 3 years | backup | 1280 | 1135 |
| On | 3 years | both | 1339 | 996 |

In both failing conditions only the first trial exceeded the limit. The individual
trial p95s were 2,925, 1,197 and 1,392 ms during backup, and 3,474, 1,065 and 900 ms
during imports. The first run used 91.5–98% of the shared host CPU during the timed
conditions. The repeat used 88.8–98.3%. The result varies enough to require a
separate browser host and repeatable resource limits before committing to a site target.

The fixture loaded 3,288,000 observations through 3,300 batches at 8,181 rows per
second. Replay reached 48,801 rows per second with no duplicates. Clean build checks
were active during seeding. Both timed experiments ran separately from the other
verification suites. After a historical insertion, the raw and daily ledgers each
contained 3,288,001 observations totalling 295,781,904,001. A 36-month aggregation
probe read 988 blocks on the raw table and 45 blocks on the daily table in each run.

All 16 backup jobs completed. In each run, 720 opens overlapped an active backup
worker. Of 360 opens scheduled alongside both imports and backups, 335 in the first
run and 302 in the repeat overlapped both activities. The last package in each run
restored 15 dashboards and an exact reading of 210 to a private project. A marker
inserted after the snapshot was visible only on the source.

| Check | First | Repeat |
| --- | ---: | ---: |
| Verify package | 53.87 s | 83.37 s |
| Restore and reopen | 56.42 s | 65.48 s |
| Source batches after cutoff | 3 | 2 |
| Peak sampled bytes | 4,696,560,162 | 4,695,683,989 |

Storage samples include database, WAL, temporary files, local scratch and packages.
Short peaks can fall between samples. These measurements exclude the dump in the
disposable container. The post-cutoff batches include refreshes and the test marker.

### Historical rc.1 results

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

### Historical storage and ingestion

A single three-year monthly query returned 36 buckets in 1.461 ms and touched 63 shared
blocks. The reference SQL over raw observations took 24.838 ms and touched 891 blocks.
The derived table and indexes occupied 48 MiB across 150 datasets. This comparison
covers one query shape on the same restored database.

The 3,300 identified batches ingested 3,288,000 observations at 8,087 rows per second
and replayed at 122,797 rows per second. An earlier seed during concurrent checks
measured 4,189 and 65,757 rows per second respectively. These observations do not
establish a write throughput guarantee. Measure the effect of wide schemas, backfill
and repeated updates to the same bucket on the intended hardware.

### Historical recovery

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
charts, filtered workloads or mixed time zones. Use the [local verification procedure](implementation.md)
while hosted workflows are disabled. Record site-specific recovery objectives, reconciliation,
alert delivery and volume headroom independently of these synthetic restore tests.
