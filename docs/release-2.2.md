# MetricHarbor 2.2.0

## Upgrade

Back up the database, packages and keys independently. Test restoration in a separate environment.
Stop writers, run the migration job through schema 019 and deploy the matching portal and worker.
Allow time and free space for the observation and history indexes. Check readiness, the displayed
version and a known dashboard before restoring traffic. For rollback, restore the previous database
and matching binaries together. Reconcile receipts accepted after the cutoff before allowing writes.

Schema 018 suspends packages whose latest check failed and retains the previous success as evidence.
It records and shortens legacy schedules longer than a week. Reverify a suspended copy before using
it. Schema 019 keeps open jobs and adds bounded histories. Finish or cancel pre-upgrade partial CSV
uploads before switching clients because the browser writes larger chunks and new file fingerprints.

## Review checklist

The table maps the 2.1 review to implementation and checks. A code change alone cannot establish
a deployment's latency, approved recovery objectives or successful hosted CI.

| Item | Change and verification path |
| --- | --- |
| C1 | Correction forms bind measure and observation IDs, reset on result replacement, guard unsaved input and ignore older replies. See [workspace tests](../tests/e2e/workspace.spec.js). |
| B1 | A failed verification suspends eligibility. Recovery, migration and last-copy checks use the latest result. [Worker tests](../tests/workspace.mjs) exercise truncation, unavailable media and successful recheck. |
| B2 | Schedules allow one to seven days or zero to disable. The worker retries a failed scheduled run within an hour. [Recovery guide](backups.md) |
| B3 | The 50-entry recovery journal pins active operations and the latest usable local backup. The test inserts 105 newer operations. |
| D1 | Begin and Apply reuse retry IDs. Staging resumes at the acknowledged position. The browser test discards the begin and stage responses. |
| D2 | The final chunk takes priority over a pending Pause. The delayed response test checks for exactly one Apply action. |
| D3 | Select matching CSV parts together. The combined plan permits 600,000 rows and 96 MiB with a 16 MiB per-part limit. Source counts are available before backup. [Migration guide](migrations.md) |
| D4 | Impact lists page, widget, dashboard revision and integration scope. A current administrator can take over an orphaned migration. Source freshness and reversal checks remain transactional. [Reconciliation](../tests/migrate-source.mjs) |
| U1 | Saving updates the current design and revision. History recovery creates another draft without changing publication. |
| U2 | Viewer preview removes administrative navigation, editing and privileged links. Public viewing still uses the separate published-only route. |
| U3 | Reference sums require compatible units, aggregation and time zone. The dialog identifies period and filters. [Comparison tests](../tests/client) |
| V1 | New KPI layouts require 3 × 3 cells and other widgets 4 × 5. Compact legacy pages stack for reading. |
| V2 | Categories use distinct abbreviations or numbered labels with a lookup key. [Touch checks](../tests/e2e/touch.spec.js) |
| V3 | Long keys wrap. Oversized readings dock outside the plot. Check mouse, touch and keyboard at both theme settings. |
| V4 | Group data is expanded on demand. Long time ranges use windows of up to 4,000 buckets. Values remain accessible separately. |
| V5 | The Series dialog remains available with direct line labels and supports independent visibility, isolation and reset. [Harbour checks](../tests/e2e/harbour.spec.js) |
| T1 | Fingerprinted browser assets, overlapping metadata requests and batched reads reduce startup work. Use the measured p95 for each load and time range. |
| T2 | Values mount 100 rows per page and unmount on close. A [browser regression](../tests/e2e/corrections.spec.js) opens and closes 21,920 points twice and checks the final page. |
| T3 | Published layouts resize without a data reload. Linked filters travel with the series request in windows of 16 widgets. |
| T4 | A read snapshot resolves dataset stamps together and batches distinct aggregation misses. SQL command counts are available with request timing. |
| T5 | Metric queries page in storage and can select a published dashboard. Additional comparison candidates load when Details opens. |
| T6 | The bounded cache tracks hit, miss, exclusion, duplicate and eviction events. Each read checks permissions and dataset generation. |
| T7 | UTC date ranges use inclusive start and exclusive end. Named field searches address a single value. The cursor preserves equal timestamps by ordering on ID. [Row tests](../tests/daily.mjs) |
| T8 | Inspection returns indexed failures for up to 1,000 records, with cancellation between chunks and physical CSV line numbers. |
| T9 | Delivery and correction histories page in SQL. Active checkpoints sort ahead of history. Manifest arrays stay off panel responses. |
| T10 | Interactive reads use consistent snapshots while writes continue to serialize. Service calls retain grant checks. |
| T11 | The workload records separate browser data and paint marks, request phases, long tasks and storage samples. It varies cache order and separates imports, exports and combined activity. |
| S1 | [Delivery](../src/Models/Imports/DeliveryState.cs) and [recovery](../src/Models/Projects/RecoveryState.cs) guard locked transitions. Job acknowledgements and inspection failures are typed. The database enforces atomic replay and dependency checks. |
| S2 | Public dates, filters, nested workspace items and failure responses are covered by [OpenAPI](openapi.json), contract checks and the public viewer test. |
| S3 | Model collection ceilings and raw identifiers in application and persistence signatures have negative [compiler controls](../build/Test-Standards.ps1). |
| S4 | Workflow tests cover refused and successful bulk revocation on existing MCP connections, failed verification, retry, preview and publication recovery. |
| R1 | Verification accepts manual reruns and archives tagged Windows and Linux builds. The Linux workflow repeats the clean-checkout cycle for stable tags and candidates. Confirm successful runs on the exact tag. |
| R2 | Installation recovery records simultaneous database and WAL use. The operator can validate site evidence independently using the rehearsal check below. |

## Local verification

The Windows checks used disposable databases and synthetic data. The predecessor rehearsals
imported a new observation using each released binary, checked the total after upgrade, then
reopened the restored database with the original binary. The rollback steps took 30.4 seconds
from 2.0.0 and 23.5 seconds from 2.1.0. These small fixtures check compatibility only.

- The 21,920-point chart probe mounted 100 rows and 414 elements on expansion. The first
  expansion took 53 ms. Closing it left zero value rows mounted. The earlier unpaged table
  added 87,688 elements. The browser test checks repeated opens, keyboard paging and the final row.
- A same-project read completed in 38 ms while a separate transaction held a project row lock
  for 1.4 seconds. This checks reader isolation under one held lock.
- `node tests/csv-capacity.mjs` exercises six 16 MiB CSV parts with 100,000 records each.
  Parsing and mapping retained the final microsecond, the part and line numbers and a sum of
  750,000. Replacing per-character concatenation with field slices reduced observed process
  peak memory from 3,250 to 749 MiB and elapsed time from 50.1 to 30.6 seconds in Node 24.
  A repeat with default heap settings took 16.4 seconds and peaked at 835 MiB. The checks
  exclude server validation, staging, cutover and reversal. A separate browser workflow
  staged and applied a small delivery and recovered a draft. It passed in 48.8 seconds
  in isolation after timing out during the parallel load test.
- The historical lookup used a UTC day filter and the `observed_page` index. With 526,080
  generated rows it read 10 shared blocks to return 101 matches in 1.99 ms. The next page
  started at the expected record. The migration panel returned 25 jobs without manifests.

| Generated observations | Jobs | Day lookup, ms | Migration panel, ms |
| ---: | ---: | ---: | ---: |
| 21,920 | 100 | 16.21 | 97.87 |
| 109,600 | 1,000 | 0.57 | 91.45 |
| 526,080 | 10,000 | 1.99 | 1,330.22 |

These are single PostgreSQL execution times on a shared host. Cache state and competing
work varied. Profile the 10,000-job case again before sizing a high-volume installation.

## Capacity and recovery

**The local performance gate failed.** Five of sixteen conditions met the page target.
All 480 completed opens returned the expected KPI and all seven chart sums. Each open
used one combined series response. The final ledger contained 3,288,001 observations
summing to 34,524,001. See the [sanitized samples and counters](capacity-2.2.0.json).

The fixture has 10 projects with 15 datasets and 15 dashboards each. Seed and replay
processed 3,288,000 observations at 6,325 and 48,979 rows per second respectively.
The seed came from `2e2c689`. The timing run used published build `4d473e2`. Both
report v2.2.0 and schema 019. Their assembly hashes are recorded separately. Subsequent
changes optimize the CSV parser, record additional evidence and include worker spool
files in future storage samples. Rerun the whole protocol on the final tag for sizing.

The Windows workstation ran PostgreSQL 17.12 in Docker, the .NET host with a processor
count of four and ten Chromium contexts on the same 12-logical-processor machine. CPU
usage reached 100% and some functional suites ran concurrently. Each condition had a
warm-up and three timed waves of ten opens. The randomized schedule ran cache-off first.
Times below are in milliseconds. Each column has its own distribution. Series includes
transport and app measures the server span for that request. The page timer ends after
the last chart and two animation frames.

| Cache | Range | Activity | Page p50 | Data p95 | Series p95 | App p95 | Page p95 | Target |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| Off | 90 days | Idle | 7232 | 8734 | 4866 | 4769 | 9000 | Miss |
| Off | 90 days | Imports | 4493 | 5115 | 1982 | 1924 | 5501 | Miss |
| Off | 90 days | Backup | 4293 | 8819 | 3776 | 3636 | 9077 | Miss |
| Off | 90 days | Imports + backup | 8895 | 21486 | 7880 | 2784 | 23076 | Miss |
| Off | 3 years | Idle | 8496 | 13126 | 9467 | 9138 | 13592 | Miss |
| Off | 3 years | Imports | 4696 | 7340 | 6015 | 5920 | 7551 | Miss |
| Off | 3 years | Backup | 3577 | 4023 | 2744 | 2587 | 4221 | Pass |
| Off | 3 years | Imports + backup | 13468 | 18401 | 14261 | 14164 | 19041 | Miss |
| On | 90 days | Idle | 3196 | 3752 | 1544 | 1507 | 4137 | Miss |
| On | 90 days | Imports | 4904 | 6547 | 3190 | 2974 | 6745 | Miss |
| On | 90 days | Backup | 5634 | 7603 | 3931 | 3573 | 8194 | Miss |
| On | 90 days | Imports + backup | 3397 | 4211 | 1606 | 1302 | 4502 | Miss |
| On | 3 years | Idle | 2536 | 2922 | 1041 | 942 | 3081 | Pass |
| On | 3 years | Imports | 1909 | 2353 | 1052 | 564 | 2561 | Pass |
| On | 3 years | Backup | 1705 | 2278 | 951 | 896 | 2491 | Pass |
| On | 3 years | Imports + backup | 2157 | 2972 | 1473 | 1466 | 3169 | Pass |

All four cached three-year conditions met 5 seconds. Every 90-day condition missed
2 seconds. For the uncached three-year mixed workload, server time on the data request
alone reached 14.16 seconds at p95. The uncached 90-day mixed workload also showed
substantial delays outside that span. Profile request scheduling, startup and database
execution separately with an independent browser host. The short counter captures cover
the start of each cache mode. No sample showed a blocked database session. Five-second
sampling can miss short waits. Neither the order nor the hardware supports a causal
estimate of cache benefit.

All eight backup tasks completed with overlapping navigation. The final package held
328,801 observations. Verification took 106.67 seconds and restoring a usable project
took another 225.56 seconds. The check verified 15 dashboards and an exact reading of
210. No batches were recorded after that snapshot cutoff. The largest simultaneous
sample was 4,540,225,792 bytes across the database, WAL and monitored files. The 226
samples excluded the worker's system temporary spool and Docker's internal dump.
This is a lower bound. The separate installation rollback test quarantined public access
and grants. It does not establish a site's recovery objectives.

### Deployment checks

The local run covered individual suites with targeted reruns. Hosted Windows and Linux
verification, three independent clean cycles, an independent load generator, assistive
technology testing and the site's recovery sign-off remain outstanding. Check the
[verification runs](https://github.com/ntulenev/MetricHarbor/actions/workflows/ci.yml)
for the exact tag. The candidate runs were blocked before runner startup by the hosting
account's billing or spending limit.

Use the [measurement protocol](operations.md). The targets remain p95 at most 2 seconds for
90 days and 5 seconds for three years. A shared workstation cannot certify another installation.
Use the same published artifact on fixed resources and retain the original report with the site
record. Measure peak usage on each volume separately, including WAL, staging, backup scratch,
indexes and both live and restored databases. Leave additional headroom for growth and sampling gaps.

Record a site exercise using the fields in the [synthetic control](../tests/client/rehearsal.test.js).
Pipe the site's JSON to `node build/check-rehearsal.mjs`. Supply approved limits and the measured
cutoff age, recovery time and volume peak. Reconcile every receipt after cutoff. Verify inventory,
fresh sign-in, refusal of old grants and public links, an interrupted storage operation and actual
alert delivery. The checker validates the supplied measurements and flags. The site operator retains
the evidence and signs off on the objectives.
