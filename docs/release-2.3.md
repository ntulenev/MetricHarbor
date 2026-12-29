# MetricHarbor 2.3.0-rc.6

This candidate keeps schema 020. Deploy the portal, its browser assets and the
worker together. Review the [upgrade procedure](#before-upgrading) and
[release checks](#release-checks-for-rc6). **Stable 2.3.0 remains blocked.**
The candidate was accepted with [known latency misses](#capacity-on-rc6).
Independent browser hardware and target installation acceptance remain open.

## Changes in rc.6

- Opening a dashboard loads the selected project and defers workspace tools.
  Interactive report authorization reads the active account and its membership
  without loading the entire roster. The measured eight-widget read went from
  22 database commands to 16.
- Both chart renderers measure widgets together after controls settle. They reuse
  label measurements and avoid drawing the same size twice. The median number of
  browser layouts fell from 18 to 4 on the ordinary and grouped examples and from
  51 to 30 on the category example.
- The worker validates and encodes backup data in bounded batches. The local
  workload checks import timing, receipt replay, backup overlap and the contents
  of a private restore.
- The [diagnostic tools](capacity-diagnostics.md) compare verified builds in
  both orders, trace navigation through visible plots and distinguish data
  latency from work in the browser. The current matrix uses a maximum of 25
  viewers, three calendar months for daily use and two years for one reader.
  Earlier results below retain their original workloads.

See the [proposed feature roadmap](roadmap.md) for what could follow 2.3.

## Changes in rc.5

- A published dashboard skips the drag-and-resize module, including when its
  viewer has edit permission. The designer downloads it together with its draft
  and metric definitions. Editors can recover a failed module download with
  **Reload page** or return to the dashboard list.
- Deploy `designer-grid.js`, `chart-engine.js`, `app.js`, `app.css` and
  `index.html` together. The host checks the versioned URL against each module's
  content before allowing immutable caching.
- The [grouped dashboard test](../tests/grouped.mjs) records the time spent
  opening the portal and can repeat the authorized series read on an already-open
  page. Grouped read samples include JSON decoding and exclude navigation and rendering.
- The [reference workload](operations.md#contention-on-one-project) adds four
  optional same-project conditions. All ten readers, the writer and the backup worker
  target a single project. The summary recomputes overlap from recorded intervals
  and checks that the project identities agree. The original 16 conditions retain
  their own thresholds and results.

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

### Release checks for rc.6

Three clean cycles from `a2e648c` each passed 61 .NET tests, 64 client tests,
17 browser tests and nine more against a separately staged release. Each cycle
covered build, formatting, types, permissions, workspace and data operations,
migration from schemas 005–019, rollback of an interrupted 020 migration and
installation restore. The [publish manifests](builds-2.3.0-rc.6.json) record
all three file sets. Their comparison hashes match after normalizing generated
HTTP Last-Modified timestamps.

The formatter reported duplicate workspace entries for the two analyzer
release-note Markdown files. Its diagnostic run required no edits across 205
files. Analyzer controls passed in the .NET CLI and Visual Studio. Separate upgrade
and rollback rehearsals passed from v2.0.0, v2.1.0 and v2.2.0. The query-cost
diagnostic covered 121 versions, 50 revoked grants and concurrent validation
and writes. The gallery checks covered both themes at widths from 360 to
1,680 pixels. All 34 screenshots were refreshed from the release publish.

Both Linux images built. Helm lint and template rendering passed. A disposable
Kubernetes 1.34 installation passed its smoke test, HTTPS sign-in, persistent
key check, upgrade and rollback. Upgrade through fresh sign-in took 38.1 s
and rollback through fresh sign-in took 25.5 s. These checks used local port
forwarding. Site ingress, issuer, storage and recovery acceptance remain open.

### Release checks for rc.5

Three clean cycles from `ad2dd3b` each passed 56 .NET tests, 42 client tests,
16 browser tests and eight additional tests against the staged publish. Each
cycle checked compilation, formatting, types, permissions, workspace operations,
imports, migration, demo behavior and full-installation recovery. The [file
manifests](builds-2.3.0-rc.5.json) preserve the raw hashes. Only generated HTTP
Last-Modified timestamps are normalized when comparing builds in one checkout.

The .NET CLI and Visual Studio analyzer controls passed. Checks covered migration
entry points 005–019, a v1.3.0 package, and binary upgrade and rollback from
v2.0.0, v2.1.0 and v2.2.0. The portal gallery was regenerated from the release
publish and inspected at widths from 360 to 1,680 pixels in both themes.

Both Linux images built. The chart passed Helm lint and template rendering. A
disposable Kubernetes 1.34 installation passed its smoke test, HTTPS sign-in,
key persistence, upgrade and rollback. Upgrade through fresh sign-in took 73.1 s
and rollback through fresh sign-in took 19.2 s. The local cluster used port
forwarding and a fixture issuer. Site ingress, issuer, keys and storage remain
unverified. Hosted workflows remained disabled.

### Grouped dashboard on rc.5

The portal bundle shrank **34.8%**, from 280,322 to 182,648 uncompressed bytes.
All 510 measured opens retrieved one series response, displayed 22,500 orders and
seven plots, and skipped the designer module. The 10-reader profile passed. Both
stress profiles exceeded the 2,000 ms objective. [Grouped timings and comparisons](grouped-2.3.0-rc.5.json)

| Readers | Opens | Data p95 | Plots p95 | Over 2 s | Read only p95 | Single reload |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 60 | 1,142 ms | 1,343 ms | 0 | 221 ms | 256 ms |
| 25 | 150 | 2,570 ms | 2,903 ms | 112 | 387 ms | 310 ms |
| 50 | 300 | 5,959 ms | 6,625 ms | 293 | 702 ms | 828 ms |

The read-only column repeats the actual series request in each already-open page
and includes JSON decoding. The 50-reader profile started that request at 3,940 ms
p95 during full navigation. Application time reached 2,189 ms p95, including pool
wait of 887 ms p95. These components overlap. A repeated fetch avoids setup,
metadata requests and rendering, so its time cannot isolate server cost alone.
The single reload took place after the read waves and closing the other contexts.

For a separate comparison the same RC.5 host served RC.4 and RC.5 browser assets
in alternating order, with three measured waves per test. RC.4 HTML, CSS and module
hashes matched the previous publish. The order and plot p95s are below.

| Readers | RC.4 first | RC.5 first | RC.5 second | RC.4 second |
| ---: | ---: | ---: | ---: | ---: |
| 25 | 3,574 ms | 4,681 ms | 2,779 ms | 3,492 ms |
| 50 | 9,582 ms | 17,987 ms | 11,750 ms | 23,050 ms |

The smaller transfer is measurable. The timing ranges overlap, so a consistent
latency improvement cannot be established on this shared host. Profile startup
and connection-pool waits with a separate browser generator before tuning limits.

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

### Capacity on rc.6

All **2,620 measured opens** returned the expected readings. **12 of 28**
conditions met the p95 limits for both data and visible plots. Sixteen missed
at least one limit. None were inconclusive. In 15 of those 16 conditions the
data already arrived late at p95. Across individual opens, 1,382 were late for
data and 1,491 were late for visible plots. These counts overlap.

The [local matrix](capacity-diagnostics.md#local-usage-matrix) used 3,288,000
synthetic observations in ten projects. The quarter contains 90 daily buckets
and has a 2,000 ms limit. The two-year request contains 24 monthly buckets and
has a 5,000 ms limit. Each cell below shows **data / visible plots** in
milliseconds at p95. A staggered wave spreads starts over five seconds.

| Readers and work | Cached | Cache bypassed |
| --- | ---: | ---: |
| 10 together, quarter | 767 / 828 | 1,639 / 1,755 |
| 1 alone, two years | 100 / 135 | 244 / 303 |
| 25 together, reads only | 2,004 / 2,117 | 6,536 / 6,671 |
| 25 together, imports | 2,642 / 2,997 | 4,617 / 4,882 |
| 25 together, backup | 2,073 / 2,222 | 3,142 / 3,281 |
| 25 together, both | 1,994 / 2,148 | 4,021 / 4,131 |
| 25 together, both on one project | 3,108 / 3,290 | 7,777 / 8,027 |
| 25 staggered, reads only | 325 / 404 | 446 / 558 |
| 25 staggered, imports | 250 / 371 | 1,088 / 1,239 |
| 25 staggered, backup | 335 / 391 | 2,738 / 2,907 |
| 25 staggered, both | 270 / 357 | 3,405 / 3,727 |
| 25 staggered, both on one project | 1,851 / 1,929 | 2,008 / 2,119 |
| Mixed wave, 24 quarter readers | 4,595 / 5,053 | 7,117 / 7,526 |
| Same mixed wave, 1 historical reader | 4,511 / 4,751 | 7,866 / 8,017 |

The browser, portal and database shared a development machine. Processor use
was close to saturation during the synchronized bursts. These numbers cannot
predict performance on a separate installation. The rc.5 and rc.6 matrices
have different ranges and concurrency, so their pass fractions do not measure
the effect of the code changes.

**Matched chart comparison.** Across 840 additional opens, the test ran the
builds before and after the chart change in both orders. At 25 simultaneous
quarter readers with caching and no writers, plot p95 improved from 3,660 to
2,940 ms in the first order and from 2,956 to 2,223 ms in the reverse order.
The time from data to plots fell from 666 to 344 ms and from 463 to 235 ms.
Both orders still exceeded the two-second end-to-end limit.

**Grouped charts.** In a separate six-wave test, data / plot p95 was
3,065 / 3,436 ms for ten readers and 3,829 / 4,084 ms for 25. Both missed.

**Background work.** The writer committed 229 updates, replayed all 229
receipts and missed 27 scheduled starts. Twelve backups completed. A private
restore recovered 328,800 rows with the expected sum of 2,945,390,400. It
excluded all 22 batches after the snapshot cutoff.

The [measurements](capacity-2.3.0-rc.6.json) come from commit `71f6232`.
The portal still displayed rc.5 during those tests. The only changes from that
commit to the clean release build at `a2e648c` were the application and chart
version numbers. The performance work stops here for this candidate.

### Three local runs on rc.5

**All three capacity runs failed the latency gate.** The 5,400 measured opens
returned the expected values, units, versions and periods. There were no failed
requests in the measured opens. **1,157 opens (21.4%) exceeded their time budget.**
The script saved the measurements and failed its assertion in each run. Stable
2.3.0 remains blocked.

| Run | Baseline conditions passed | Same-project conditions passed | Late opens out of 1,800 | CPU busy across conditions |
| --- | ---: | ---: | ---: | ---: |
| [1](capacity-2.3.0-rc.5.json) | 9 / 16 | 3 / 4 | 289 | 95.8–100% |
| [2](capacity-2.3.0-rc.5-run2.json) | 8 / 16 | 2 / 4 | 355 | 81.5–99.9% |
| [3](capacity-2.3.0-rc.5-run3.json) | 8 / 16 | 2 / 4 | 513 | 95.9–100% |

Each run used the same RC.5 publish and the same 3,288,000-observation dump,
ten Chromium contexts on the application machine and PostgreSQL 17.12 in Docker.
The host ran with `DOTNET_PROCESSOR_COUNT=4`. Each condition had a warm-up
followed by three trials of three ten-reader waves. The last four rows target the
same project for reading, importing and backup capture. Each had 69–90 opens
overlapping both operations on that project, versus zero to two per combined
baseline condition in the previous candidate. All workload coverage checks passed.

Cells show **p95 data / plots in milliseconds**. Bold cells missed at least one
limit. The time budget for each measure is 2,000 ms for 90 days and 5,000 ms
for three years. Both must pass independently. Cache refers to the series cache.

| Cache | Period | Activity | Run 1 | Run 2 | Run 3 |
| --- | --- | --- | ---: | ---: | ---: |
| Off | 90 days | idle | **2529 / 2670** | **5305 / 5541** | **2135 / 2345** |
| Off | 90 days | imports | **2527 / 2778** | **2520 / 2762** | **3130 / 3495** |
| Off | 90 days | backup | **2307 / 2641** | 1254 / 1394 | **3707 / 3873** |
| Off | 90 days | both | **3433 / 3747** | **6800 / 7196** | **2332 / 2510** |
| Off | 3 years | idle | 2084 / 2309 | 3000 / 3259 | 897 / 1037 |
| Off | 3 years | imports | 1965 / 2228 | 1688 / 1883 | 3526 / 3947 |
| Off | 3 years | backup | 3401 / 3606 | 1723 / 1986 | 2358 / 2676 |
| Off | 3 years | both | 2176 / 2372 | 1574 / 1832 | 1517 / 1783 |
| On | 90 days | idle | **2353 / 2602** | **2059 / 2243** | **4189 / 4506** |
| On | 90 days | imports | **4749 / 5067** | **5599 / 5846** | **4232 / 4834** |
| On | 90 days | backup | 1631 / 1801 | **2278 / 2468** | 1545 / 1711 |
| On | 90 days | both | **5071 / 5714** | **3470 / 3691** | **4875 / 5247** |
| On | 3 years | idle | 1303 / 1469 | 3320 / 3620 | 3389 / 3665 |
| On | 3 years | imports | 2301 / 2507 | 2240 / 2365 | **5528 / 5863** |
| On | 3 years | backup | 1706 / 1870 | **5267 / 5444** | 3935 / 4644 |
| On | 3 years | both | 1524 / 1726 | 4327 / 4543 | 4554 / 4772 |
| Off | 90 days | Both on one project | 1241 / 1361 | **6298 / 6620** | **2878 / 3127** |
| Off | 3 years | Both on one project | 1619 / 1756 | **10587 / 10721** | 2597 / 2765 |
| On | 90 days | Both on one project | **6150 / 6269** | 1579 / 1791 | **3570 / 4063** |
| On | 3 years | Both on one project | 2410 / 2715 | 1231 / 1463 | 1948 / 2125 |

The 90-day idle, import and combined cases missed the budget in every run with
the cache both on and off. Of the 1,157 late opens, 347 started the series
request after the deadline and 860 finished the response after the deadline.
The latter count includes the former. Recorded application time for that request
alone exceeded the whole budget in 14 cases. Time to data was late in 914 opens.
Check navigation, script startup, metadata requests and rendering alongside
database and pool timings. Host contention is a possible contributor. These
measurements do not isolate its effect or demonstrate a causal regression.

After each matrix, plot p95 across 150 different dashboards was 6,521, 2,963 and
1,889 ms. For 30 opens of a shared dashboard it was 1,576, 1,862 and 1,020 ms.
Ten filtered reads reached 81, 136 and 104 ms p95. These are separate diagnostics.

### Data and recovery on rc.5

The 3,300 batches replayed without changing the ledger. Following correction,
reversal and an extra observation, raw and daily totals agreed on 3,288,001
observations and a sum of 295,781,904,001. Aggregating 36 months used 55 blocks
from daily summaries and 966 from raw records. Measured execution times were
1.37–4.07 ms and 19.90–68.68 ms respectively.

With 121 versions and 50 revoked grants, the [query diagnostic](../tests/query-cost.mjs)
measured p95 of 37.59 ms for an editor, 41.68 ms for a service and 23.14 ms for a
pinned lookup. A write alone took 40.53 ms at p95. Completing two concurrent
1,000-row validations and one write took 104.51 ms at p95.

All 36 project backups completed. Each run verified the final package and restored
it to a new project. Verification took 72.6–97.0 seconds and restore through a
checked reading took another 94.6–151.4 seconds. The restores excluded the
post-cutoff marker with 16, 17 and 25 batches after cutoff. The highest combined
storage sample was 5,320,331,899 bytes. It includes the database, WAL, temporary
files, spool, packages and test files. Sampling can miss brief peaks.

### Stable release blockers

1. Recheck the [current usage matrix](capacity-diagnostics.md#local-usage-matrix)
   and grouped charts with independent browser hardware and fixed server and
   database resources. Keep 25 viewers as the maximum, with three months for
   normal use and a single two-year reader. Retain the older stress runs as history.
2. Resolve the latency misses and repeat the [reference procedure](operations.md)
   on one immutable publish. Record three consecutive passes for supported
   workloads, including values, overlap, data and plot timings.
3. Complete [installation acceptance](deployment.md) for ingress, issuer, storage,
   keys, alert delivery, backup custody and the site's recovery objectives.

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
