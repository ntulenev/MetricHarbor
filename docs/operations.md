# Operating MetricHarbor

Use one host and PostgreSQL 17. Route only ready pods. Scrape process and database metrics on the internal network. Take storage measurements on the database volume separately from data protection keys and backups.

Set `HARBOR_BROWSER_WAVE=1` to replace the nine API clients with independent Chromium contexts. The first page after each process restart is recorded separately. PostgreSQL and OS caches remain available. Record failures separately from completed page percentiles. Use the same build for seed and reuse, and run the ten-browser test on an independent load generator when sizing the production host.

Subscribe to `harbor.tools` for MCP outcomes even when HTTP returns 200. Track `harbor.commands` per route and the matching activity tag to sum database commands for a browser page trace. Keep measurements free of parameter values. Assess disk peaks with the volume monitor during seed, replay, upgrade and restore.

## Telemetry and escalation

For repeatable-read snapshots, the shared advisory lock and first lookup travel in
one batch. The lock timer runs until the driver receives the first result row. This
is an upper bound that can include buffering, lookup execution and scheduling.
Do not interpret it as time blocked on the lock or compare it directly with
pre-batching values. Database duration includes that interval. Both statements
still count toward the command total. Use PostgreSQL wait samples to check blocking.

Subscribe a .NET meter listener to `MetricHarbor`. The duration histograms `harbor.request`, `harbor.pool`, `harbor.locks`, `harbor.database` and `harbor.import` use milliseconds. Pool measures acquiring a connection and locks measures the coordination lock. Database measures individual successful command durations including project locks. Import includes validation and idempotent replay. Group by channel and outcome. `harbor.freshness` samples seconds since the latest import on queried datasets. This sample needs an independent schedule monitor for datasets nobody reads.

The same meter separates contention by one fixed `workload` label. `report` covers
interactive edition requests, `review` covers scheduled review processing, `alert`
covers due monitor scans and `general` covers the remaining transactions. No project,
user, filter or connection string appears in these labels.

| Histogram (ms) | Scope |
| --- | --- |
| `harbor.work.pool` | Connection acquisition, including failed and cancelled attempts |
| `harbor.work.transaction` | Transaction start through commit or rollback, including coordination and project locks |
| `harbor.work.project` | Round trip to acquire a project row lock, including the header query. Snapshot reads without a lock do not emit this sample |
| `harbor.work.lag` | Elapsed time from dispatch eligibility to processing after the project lock. Reviews use actual enqueue time for the first draft, the local calendar boundary for later drafts and the end of backoff for retries |
| `harbor.work.render` | Widget calculation and projection for a new manual or scheduled draft, including failed renders. Replaying a retained capture skips rendering |

Compare distributions across the same time window. Durations overlap, so adding them
would double count waits. Lag measures dispatched work only. A stalled worker can
produce no samples at all. Check worker liveness separately and keep the application
and database clocks synchronized. Negative lag from clock skew is clamped to zero.

Manual and scheduled capture hold the project write lock through rendering,
capacity validation, insertion and audit. Scheduled progress commits in that
transaction. During an authorized capacity run, compare overlapping imports,
backups and scheduled reviews with a baseline on the same host. Record pool,
project-lock, transaction and render distributions separately by workload.
Keep the single transaction until measurements justify investigating reservation
and revalidation. Any alternative must preserve the last-slot race at 199 of
200 editions, rollback, replay and consistent source snapshots.

The host returns X-Trace-Id and logs the route template, response status and duration. Correlate with ASP.NET Core and Npgsql activity events using the same trace. Count 409 and 412 separately from server errors. Do not collect authorization headers, form contents, request paths with identifiers, SQL parameter values or raw MCP arguments. Keep failed job logs restricted to operators. Browser diagnostics in CI are synthetic screenshots only with three-day retention.

Feed rounded five-minute aggregates to `node build/check-health.mjs` on standard input. Exit zero is healthy. An invalid feed or a threshold breach exits nonzero. Connect the exit status to the installation's on-call receiver. Supply a JSON object with all of these fields.

```json
{"migrationFailures":0,"unreadyMinutes":0,"errorPercent":0,"page90P95Ms":800,
 "page36MonthsP95Ms":1600,"volumePercent":35,"backupAgeHours":6,"poolP95Ms":1,"lockP95Ms":5}
```

Source the first two fields from the migration Job and readiness checks, error percentage from 5xx requests, page timing from a synthetic eight-widget browser and volume and backup readings from the database operator. Missing input must alert. Investigate sustained storage growth before the 75% threshold. For lock delays inspect pg_stat_activity wait events, then query plans and concurrent imports. Keep observation payloads out of diagnostics.

## Reproducing the capacity check

For the local 25-viewer workload, follow the [usage matrix](capacity-diagnostics.md#local-usage-matrix).
The reference protocol below preserves the historical three-year comparison.

Build Release first. Set HARBOR_DLL to the Release MetricHarbor.dll and run `node build/capacity.mjs --seed`. Start with at least 20 GiB free. This creates a disposable database, provisions ten projects, 150 datasets and 150 dashboards, sends 3,300 identified batches through REST, repeats them, verifies the totals and saves an off-volume synthetic dump under the ignored src/Host.Tests/bin/TestRuns/capacity-1.1. Run `node build/capacity.mjs --reuse` to restore into another disposable database, verify references, perform corrections and time pages. Only use dumps produced by this fixture. A later run replaces the local report. Run before cleanup.

The current fixture gives each project, dataset and day a different total. The harness
checks the entire ledger against a closed-form sum. It also checks the dates and amounts
in every displayed chart against independently calculated buckets after each timed wave.
Regenerate the seed when upgrading the fixture or changing the published directory.
Use the same directory for both steps. The summary checks its full file digest.

Each group of ten page opens includes one Chromium page with charts and nine API clients fetching the published snapshot and eight widget responses. Projects rotate through the browser. Eight independent datasets supply one KPI and seven charts. The first open is excluded. Compare application aggregation caching disabled and enabled, with PostgreSQL and OS caches available in both cases. This isolates application-cache misses from disk startup. A concurrent writer targets one project per second, rotating projects and refreshing twenty rows. Three runs of ten waves produce 300 page samples per condition. A failed request fails the run. Both the combined page p95 and the browser subset p95 must stay within two seconds for 90 days and five seconds for three years. The report includes request percentiles, browser completion, relation sizes, temp and WAL readings, a representative PostgreSQL plan and correction checks. Storage samples are snapshots. Use a volume monitor to capture high-water marks.

Set `HARBOR_BACKUP_WAVE=1` alongside `HARBOR_BROWSER_WAVE=1` to run separate idle, imports, backup and combined workloads in randomized order. The harness creates a temporary key per run. It records queue time, package size, overlap with the browser wave, and before and after storage readings. After the last wave, it verifies the last package and restores it privately. A five-second sampler tracks database, index, temporary file, WAL, scratch and package bytes as well as waiting sessions. These are sampled peaks and can miss short spikes. Index bytes are already included in database size. Time to a usable copy includes checking the dashboard list and an exact REST value. The report counts accepted batches after the snapshot cutoff separately from the copy duration.
The drill adds a distinctive row after the snapshot, verifies it on the source, then
checks its absence on the recovered copy. For each workload the report counts browser
navigation intervals overlapping an upload, a running backup worker, or both. These are
client-side times. A worker can be waiting on storage during an overlap. These batches can include idempotent data refreshes. They are not a count of lost observations.

For additional measurements, set HARBOR_COUNTERS to the path of a local dotnet-counters executable before the reuse run. The runner captures 30 seconds from each new host using the MetricHarbor and System.Runtime meters. Find disabled.csv and warm.csv beside the report. Compare time intervals with activity, as a quiet interval has no latency distribution.
To include the two 30-second counter files in the summary, pass the report path followed
by `--counters`. Use the files from the same run. The pool, lock and database series
contain per-interval p95 values. Counter samples do not span every scenario. The per-open
SQL totals count commands reported by API responses and exclude static assets.

Cache entries identify the metric version, dataset, dates, interval, grouping field and ordered dimension filters. They contain no permission decisions or links. Every request rechecks access, publication, dataset transaction generation and import instant. The process keeps at most 512 series with up to 25,000 points each and shared ceilings of 200,000 points and 2,000,000 label characters. Monitor hits, misses, exclusions, duplicates and evictions through harbor.series.cache. Set Database__CacheSeries to false to bypass it. Restart the host after restoring a database.

## Measuring published pages

GET `/api/v1/projects/{projectId}/dashboards/{id}/pages/{page}/series` takes
`from`, `to` and `publication`. It returns series by widget ID in a consistent snapshot
with one publication check, up to 16 widgets and 100,000 points per request. The portal sends
linked filters with the request and splits larger pages by widget position. It can still read widgets independently
to isolate failures. A grant's last-use timestamp has one-minute resolution. Grant
scope and revocation are checked on each request.

The manual Reference workload workflow seeds 3,288,000 synthetic observations, then
runs three repetitions of three ten-browser waves per condition. It checks all eight sums, records
resource timing, WAL volume and upload latency, and retains the JSON report for
three days. Value inspection happens after the render timer stops. Keep the 2 s
and 5 s targets. CI runners share resources and cannot establish capacity for a
specific installation. Repeat from an independent generator on representative
hosts before committing to a throughput or latency objective.

For the three-wave ten-browser profile with backups, run
`node build/reference-summary.mjs path/to/report.json` against the downloaded
`synthetic-measurements` artifact. The script checks the ledger, browser sample sizes,
request counts and backup completion. A failed latency assertion still leaves the
measurements available for review. Each `withinLimit` result uses the original page
threshold. The summary omits generated identifiers, request paths and disk names.

The browser records `harbor-data` after the last widget receives its data and `harbor-plots`
after two animation frames following render. Both use the current document's time origin.
The harness separately records automation elapsed time, long tasks and the series request's
server timing. The summary records each raw sample in the order data-ready, usable plots, harness,
series start, series end, bytes and server timing. Latencies are milliseconds.

For separate browser hardware, use a trusted isolated Playwright server accessible at
`HARBOR_BROWSER_ENDPOINT`. For both capacity and grouped tests reserve two unused loopback
ports on both machines. Set `HARBOR_BROWSER_ORIGIN` and `HARBOR_BROWSER_ISSUER` to distinct
`http://127.0.0.1:PORT` origins with ports above 1023. On the isolated browser machine
forward each loopback port to the corresponding loopback port on the application machine.
The runner binds the local portal and issuer to those exact ports. The real browser login
exercises both forwards and the callback before measurement. Omit all three settings locally.
Keep the test network isolated. Record OS, CPU and memory limits and available storage with
the report. Run long enough to cover the intended writer cadence and at least one full backup.

## Reproducible local capacity runs

Set `HARBOR_CAPACITY_LABEL` to a short identifier such as `candidate-a` for both seed
and reuse. This selects a separate test directory with that suffix. Keep one seed per
publish. The runner compares the entire manifest and executable before starting a restore,
then verifies the live version. Reuse archives the previous attempt under `history`.
Start a new label before reseeding. Preserve the raw report and counter files before cleanup.
Only the sanitized summary belongs in release evidence.

Use the same `HARBOR_SCHEDULE_SEED` for paired runs. When omitted, a random seed is
recorded. The schedule preserves the baseline when same-project tests are enabled.
Report the measured harness commit and hash separately from the original seed build.
`liveHost` samples the current application process, database image and settings, guest
limits, available memory, free space and one second of idle host activity on reuse.
Unknown values are null. The processor-count setting is a hint, not a CPU reservation.
Record external CPU and memory allocations separately if the platform cannot expose them.

Set `HARBOR_FIRST_TOUCH=1` for a separate, untimed-by-the-gate comparison of the first
open after a cache-enabled restart in a fresh authenticated context and a second open.
Neither clears PostgreSQL nor OS caches. Every measured wave reports start, completion
and validation end on the runner clock, plus reader slots and plot p95. Upload counts,
relative starts and ends, rows per second and missed one-second ticks expose slow writers.
The release summary requires three trials of three complete waves and checks reader
identity, ordering, marks and activity. An overlap shortfall stays inconclusive.
Run `node --test tests/client/capacity-controls.test.js` to recompute the 108 archived
decisions and check deliberately corrupted evidence. The archives retain overlap counts
but lack raw activity intervals and per-reader slots.

## RC.4 reference evidence

Use one unchanged published directory for seed and reuse. For the ten-reader reference
run set HARBOR_BROWSER_WAVE=1, HARBOR_BACKUP_WAVE=1, HARBOR_REPEATS=3 and HARBOR_ROUNDS=3.
Run `node build/reference-summary.mjs` after reuse, including after a missed budget.
Keep each run separate. Compare three consecutive controlled runs on a dedicated browser
host with fixed server and database resources. Preserve CPU, effective RAM, volume type,
browser, runtime and PostgreSQL settings with the results. An unset container limit does
not measure resources available on a shared machine.

The harness now checks complete displayed calendar bounds, exact KPI text, units and
versions, and records the document response and API timings. Each series timing includes
cumulative database, pool and coordination time. Coordination also includes work measured
by database duration. Do not add these components. The same-origin response trace ID
can be used with the corresponding server log. Keep detailed traces local.

Data and visible plots must independently meet their budgets with zero failures.
For a busy condition require at least ten qualifying navigations across its trials.
The backup interval covers capture through package placement. A combined open must
intersect the upload and capture simultaneously. Same-project counts are separate.
Insufficient overlap is inconclusive. The 150-dashboard rotation, 30 shared-project
opens and ten filtered raw reads are separate diagnostics after the timed matrix.
They preserve the original baseline. The grouped, multi-window and civil-calendar
regressions exercise additional shapes independently.

## Contention on one project

Set `HARBOR_SHARED_WAVE=1` alongside the ten-browser and backup flags above. After
the normal eight conditions in each cache mode, the runner opens the same dashboard
for all ten readers during a backup and repeated updates on that project. It checks
90 days and three years separately. The updates resubmit the same 20 observations
to keep the reference totals deterministic. Separate corrections verify changed data.
The additional samples use the same p95 budgets and require at least ten reads
per condition overlapping both operations on that project. Compare the four
`sharedConditions` independently of the 16 baseline `conditions`. The report checks
the actual intervals and project identity before accepting the overlap counts.

Serve `designer-grid.js` with the other browser assets. Its fingerprint is in the
application bundle. Editors load it when opening the designer. Reading a published
dashboard does not require the grid module.
