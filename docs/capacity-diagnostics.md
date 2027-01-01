# Comparing local dashboard latency

For the separate report catalog workload, see the [3.5 capacity decision](retention-3.5.md#deferred-catalog-experiment).

These experiments use the local test issuer, disposable PostgreSQL containers and a
Playwright browser. They change no portal, database migration or API code. Run them
sequentially on an idle host. Keep build jobs, other test suites and unrelated load
off the measurement machine. Record the power settings, effective CPU allocation,
available RAM, Docker VM and storage configuration. Reuse fixed server resources
when switching to the [separate browser profile](operations.md#measuring-published-pages).

## Accepted local baseline

The [RC.4 reference](../build/usage-baseline.json) records the first complete, reconciled
local matrix on application commit `2b8ff84`. Each entry gives the timed count, data and plot
p95 in milliseconds and whether the required overlap was observed. This is the accepted
performance level for this machine. Keep the 2 s and 5 s goals in the original reports.
The matrix had 23 passes, four misses and one inconclusive population.

| Condition | Readers in population | Timed opens | Data p95 | Plot p95 |
| --- | ---: | ---: | ---: | ---: |
| Cached burst, idle | 25 | 75 | 2253 ms | 2497 ms |
| Cached burst, imports | 25 | 75 | 2091 ms | 2433 ms |
| Cached burst, backup | 25 | 75 | 2714 ms | 2855 ms |
| Bypass, mixed quarter | 24 | 480 | 2080 ms | 2160 ms |
| Cached staggered, imports and backup | 25 | 75 | 150 ms | 196 ms |

The last row had nine simultaneous overlaps against a minimum of ten. A separate repeat
had seven. Keep that row inconclusive until a qualified reference is agreed. A later
repeat met the goals in all five cached bursts. These opens share the local machine
with the browser, database and test driver. Navigation, chart rendering and database
work all contribute. The run did not show a sustained database blocker.

Run load tests only on request. For an offline comparison, supply one saved full matrix
report and optionally an independent repeat of the same build. Check the machine,
browser, data, instrumentation and workload match before interpreting the result.

```powershell
node build/compare-usage.mjs first/report.json repeat/report.json
```

The comparator recalculates nearest-rank p95 and overlap from timed opens. Compare each
population and metric separately. A rise **over 10% and over 50 ms** gives a warning
(exit 2). The same increase in both runs requires investigation (exit 1). Incomplete
coverage stays inconclusive and cannot establish improvement or regression. An invalid
report fails validation. Read the coverage column even on exit 0. Review timeouts,
incorrect data and other failures independently. Never replace the reference automatically.

## Local usage matrix

The expected maximum is 25 signed-in viewers. Use three calendar months for daily
work and reserve two years for one viewer at a time. This test changes dashboard
defaults through the API on a disposable restore. The database still holds all
3,288,000 observations over three years. Concurrent three-year reads and 50-viewer
stress tests are outside this matrix. The application date limits are unchanged.

| Workload | Active viewers | Starts per wave | Waves | Opens per cache setting |
| --- | ---: | --- | ---: | ---: |
| Normal quarter | 10 | Together | 3 | 30 |
| Single historical reader | 1 | Serial | 30 | 30 |
| Peak quarter, each of five loads | 25 | Together | 3 | 75 per load |
| Staggered quarter, each of five loads | 25 | Evenly over 5 seconds | 3 | 75 per load |
| Mixed peak | 24 quarter and 1 history | Together | 20 | 480 quarter and 20 history |

The five loads are reads alone, imports, backup, imports with backup, and imports
with backup on the same project as all viewers. Otherwise viewers cycle across ten
projects. A writer attempts one 20-row update per second on the quarter's final day.
The backup worker captures the first project. A signed-in viewer has an independent
Chromium context and viewer membership on each project. Background workers do not
add browser sessions. Five seconds is a synthetic spread for comparison. Only the
synchronized waves attempt to have every page in flight at once.

| Period | Dates in UTC, end excluded | Chart buckets | p95 data and visible plots |
| --- | --- | --- | --- |
| Quarter | 2026-01-01 to 2026-04-01 | 90 days | Each at most 2,000 ms |
| History | 2027-01-01 to 2029-01-01 | 24 months including February 2028 | Each at most 5,000 ms |

In a fresh shell, use a dedicated label starting with `usage` and an immutable
Release publish. Install the dependencies and Chromium from the
[verification procedure](implementation.md#repeat-from-a-checkout).

```powershell
$env:HARBOR_DLL = (Resolve-Path 'src/MetricHarbor/bin/Release/net10.0/publish/MetricHarbor.dll').Path
$env:DOTNET_PROCESSOR_COUNT = '4'
$env:HARBOR_CAPACITY_LABEL = 'usage25'
node build/capacity.mjs --seed
node build/capacity.mjs --reuse --usage-matrix
```

For an existing verified seed of the identical publish, copy only `report.json`,
`projects.json` and `harbor.dump` from its reference directory into a fresh
`src/Host.Tests/bin/TestRuns/capacity-1.1-usage25` directory and omit the seed step.
The harness compares publish hashes, version and both raw and daily totals. Previous
attempts with a restore time are saved in the label's `history` directory.

Measure one warm-up wave per condition outside the samples. Time full navigations
from the browser's navigation origin to `harbor-data` and `harbor-plots`. After
each wave check the publication and period, KPI, seven plots, versions, units and
all rendered dates and sums. A request or correctness failure aborts the run.
Repeat with the series cache enabled and bypassed on separate host starts.
Bypassing this cache leaves browser, filesystem and database caches intact.

Inspect `report.json` in the label directory. Read each `metrics` entry separately,
including the two populations in `mixed`. The nearest-rank p95 is calculated per
condition and range. `peaks` counts overlapping navigation-to-plot intervals per wave.
Require at least one full-width synchronized wave and ten actual overlaps with
the requested background work. Combined loads require simultaneous overlap during
capture. Missing coverage makes an otherwise passing result inconclusive.
Review late counts, writer cadence and capture overlap alongside the percentiles.
The runner exits nonzero for a miss or inadequate coverage after recording the
remaining conditions. Check `usageReconciled` and `usageOutcomes` for completeness.
These single-host diagnostics cannot qualify a release. Keep the earlier
ten-reader protocol below for comparisons to older candidates.

### Workload isolation and recovery

Append `--workload-review` to the standalone `--reuse --usage-matrix` command for a
shorter diagnostic. By default it runs the five synchronized 25-viewer quarter workloads
with caching enabled. For an inconclusive overlap check, add one existing staggered
workload by name, for example `--workload-review --also=staggered-both`. This repeats
the same three waves and overlap requirement after the five bursts. Keep both
results. The diagnostic cannot replace the full two-mode run. Both standalone
profiles verify the final completed backup and restore a private copy after timing.
The drill checks the captured batch count, row count, exact sum, daily totals,
missing post-cutoff marker, single administrator and absence of public access and grants.
Use a fresh output label. The source and restored project exist only in the test container.

The writer uses one clock and one outstanding request. Slow requests skip overdue
slots. Review the actual starts, missed ticks, write latency and completed rows per
second. After timing, each write is replayed with its original batch ID and must
return the same receipt. Pressure samples bracket the synchronized cases and cover
the whole container, including setup of any job, worker completion and database
activity. They include queue boundaries, database growth, WAL generated and,
where available, cgroup CPU and block I/O deltas. A missing counter stays null.

The disposable worker reports its process CPU, peak RSS, stream time, frame
assembly, spool writes, sync, placement and completion. PostgreSQL reports time
from snapshot start through metadata, observation output and remaining checks
immediately before commit. Output includes pipe backpressure. Frame and spool
work overlap the database snapshot and are part of stream time. Do not sum those
timers. The project package has no compression stage. The initial database dump
is a different operation. Timing details never enter the package or its manifest.

### Timing and interference checks

For interval diagnostics, install `dotnet-counters` 10 under
`src/Host.Tests/bin/TestRuns/tools` and set `HARBOR_COUNTERS` to the absolute path
of its executable before the reuse step. A standalone matrix then enables
PostgreSQL statement statistics and collects one-second host, database and
runtime samples. The filtered records are under `cached-telemetry` and
`bypass-telemetry`. The unfiltered counter CSV can contain connection details.
Keep it private and remove it with the scratch directory. Check for collection
errors and absent samples before drawing conclusions.

Each completed case has a separate `warmup` array with wave index -1. Only
the first one per host start represents the first dashboard navigation after
sign-in. Browser assets, filesystem pages and database pages can already be warm.
Compare `seriesStart`, `seriesEnd`, `data` and `plots` within each sample before
taking percentiles. Browser timings include scheduling and transfer. The
`server.sql` field counts commands. The `server.locks` duration covers advisory
coordination and overlaps database time. For project lock acquisition and
transaction timing use the [workload histograms](operations.md). The collected
p95 values are for individual one-second intervals. Keep them separate from
percentiles computed over every page open.

#### Investigating a slow navigation

The local usage matrix keeps the original scores even when an entire wave stalls.
Both `samples` and `warmup` include a `navigation` object per viewer. The browser
reads the timing entries in the existing evaluation after the plots mark. There
are no extra requests, injected scripts or DevTools sessions during the wave.
Inspect one slow sample and its peers in the same wave before comparing cases.

1. On the runner clock, subtract the matching `navigationWaves.start` and the
   viewer's scheduled `delay` from `navigation.dispatch` to check late starts.
   The runner calls Playwright at `dispatch` and sees its load callback at
   `gotoDone`. The latter includes any delay in observing a completed load.
   `peakLag` measures the largest delay beyond a 100 ms runner timer, measured
   at `lagAt`. The wave ends after collecting all page timings and before table
   checks. A large delay shows runner interference without identifying its cause.
2. The sample's `start` is the browser origin relative to the runner origin.
   Estimate dispatch to navigation by subtracting `navigation.dispatch` from
   `start`. Check alignment using `cached-clock` or `bypass-clock`. Each records
   the best of five clock exchanges before and after the cases on one viewer.
   Add `usagePlan.timeOrigin + offset` to the estimate for a clock correction.
   Treat differences within the reported uncertainty or clock drift as ambiguous.
3. All browser milestones use milliseconds from navigation start. Compare
   `fetchStart`, DNS and connection boundaries, then `requestStart` to identify
   a delay before the browser sent the document request. Compare `responseStart`
   minus `requestStart` with `navigation.app`, the server duration through the
   start of the response. HTTP queuing, transport and scheduling can all affect
   this first-byte interval. A small app duration alone cannot exclude a wait
   before the first middleware. Check `transferSize` and `status` for context.
   A missing server timer or a wholly cached response leaves `app` null.
4. Compare the sample's `documentEnd`, `scriptEnd` and API timings with
   `navigation.domInteractive`, `domContentLoaded`, `loadEnd`, `firstPaint`
   and `contentfulPaint`. An unobserved paint stays null. Neither paint event
   implies that all charts have been drawn. The original `data` and `plots`
   marks remain the two latency checks. Never subtract a stall from either.

#### Supplemental runs

Two additional diagnostics use fresh restores of the identical seed. Copy the
three seed files described above into separate directories for these labels
before execution. Keep the same Release publish and runtime settings throughout.

```powershell
$env:HARBOR_CAPACITY_LABEL = 'usage-repeat-check'
node build/capacity.mjs --reuse --usage-matrix --repeat-peak
$env:HARBOR_CAPACITY_LABEL = 'usage-jobs-check'
node build/capacity.mjs --reuse --usage-matrix --job-interference
```

- The repeat keeps the original direct links, normal and historical warm-up
  sequence, then measures a synchronized 25-reader burst without background
  work in each cache mode. Retain the original result alongside the repeat.
- The jobs run uses the portal's project and dashboard slugs, with series caching
  enabled. It compares two 25-reader same-project bursts with imports and
  backup. The second arms a scheduled monthly review and an alert on that
  project. It checks the completed draft and raised alert against the fixture.
  The previous UTC month and yesterday must both fall inside 2026–2028.
  The final three conditions check the same slug route with reads alone.
- Inspect `jobEvidence` for actual event timestamps and active reader counts.
  The writer window includes idle gaps. Only `importInFlight` confirms a
  concurrent HTTP request at that event. A single event cannot establish
  sustained throughput or a database wait. An alignment miss is inconclusive.

Both runs are supplemental. They never replace scores from the full matrix.

### Chart frame diagnostics

Point `HARBOR_DLL` at a Release publish, set `HARBOR_FRAME_LABEL` to a new short
lowercase label and run `node tests/chart-frames.mjs`. Repeat with the other
publish under a separate label. Keep the same viewport and use an idle host.
The probe runs one warm-up and nine measured navigations per dashboard, covering
seven ordinary timelines, grouped timelines and the separate category renderer.
It checks the exact KPI, seven SVGs and the absence of eager table rendering.
The private summary under `src/Host.Tests/bin/TestRuns/frames-<label>` contains
measurements and the publish identity.

JSON delivery can include waiting for the response body. The metadata tail is
the delay from series response end until the last outstanding metadata decode.
Subscriber delivery runs through the application data mark. From that mark the
probe measures time to the first size read, time through the appearance of all
seven SVGs and remaining time to the normal two-frame plots mark. Geometry getters
and canvas measurement are timed within that work. DevTools layout and style
counters cover the navigation, including work before the series request.
The intervals overlap and browser instrumentation adds overhead. Use this test
to diagnose forced layout, then measure uninstrumented opens separately.

The grouped test accepts `HARBOR_GROUP_LABEL` to retain each run in a separate
directory. Use `--profile-reads` for the additional warm series requests. Keep
the ten-reader check and 25-reader stress results separate.

### Matched startup trials

For code changes that keep the same schema and version, use a fresh label beginning
with `usage-compare`. Copy the three verified seed files as above. Keep `HARBOR_DLL`
pointing to the original seed publish. After the seed restore, migration, identity
setup and period configuration, run the control and each candidate in both orders
against the same database. Supply one or two local publish directories, for example

```powershell
node build/capacity.mjs --reuse --usage-matrix --compare-viewer path/to/startup path/to/read
node build/capacity.mjs --reuse --usage-matrix --mixed-only --compare-viewer path/to/read
```

Each restart checks the build digest, version and served JavaScript, HTML and CSS.
Each trial signs in new browser contexts and runs the normal, single, burst-idle
and staggered-idle cases with the default cache. Use a separate label and
`--mixed-only` for the 20 mixed waves per trial. This scores 24 quarter readers
and one historical reader independently. Compare data, plot, pre-series
and SQL command counts by trial. Inspect `viewerTrials` for the order and actual
publish hashes. The top-level build identifies the seed host. This read-only
comparison excludes background operations and does not replace a full matrix run.

### Compare reporting implementations with identical UI assets

Use the same fresh `usage-compare` label procedure. The original verified seed
host restores and migrates the disposable database. Put `--same-ui` before
`--compare-viewer` and supply the control publish first, followed by one or two
candidate directories. The runner compares the JavaScript, CSS and HTML hashes
before accepting the builds. This profile includes the mixed workload alongside
the four startup cases. Add `--mixed-only` before `--compare-viewer` to narrow it.

```powershell
$env:DOTNET_PROCESSOR_COUNT = '4'
$env:HARBOR_TRIAL_CPUS = '4'
node build/capacity.mjs --reuse --usage-matrix --same-ui --compare-viewer path/to/control path/to/candidate
```

The optional CPU setting binds each test application process to the first N logical
processors and caps the disposable database at N CPUs on Windows or Linux.
It does not reserve those processors or isolate the browser. The process-count hint
must match. On Linux this requires taskset and the requested CPU IDs must be available.

Before each browser trial, the runner uses 25 synthetic reader tokens to retrieve
the published board. It warms up three waves and measures 40 waves, validating
the board identity and revision. The probe resets statement counters only in the
disposable database. Its access statement totals include the account, project and
membership reads. Set `HARBOR_COUNTERS` to a local dotnet-counters executable for
optional allocation and thread pool samples. Allocation is an estimate from one-second
process rates including idle time around the probe. The collector stops before
browser login. These API durations exclude chart data and rendering and have no
browser latency verdict.

## Prepare the candidates

Follow the [reference seed procedure](operations.md#reproducing-the-capacity-check)
for each candidate. Start each seed with an empty label directory. Use one immutable
Release publish per version, verified against the source tag. The comparison runner
expects the two test directories `capacity-1.1-rc4` and `capacity-1.1-rc5` under
`src/Host.Tests/bin/TestRuns`. Use `HARBOR_CAPACITY_LABEL=rc4` and then `rc5`.
When seeding with the original tagged harness, copy the corresponding
`harbor.dump`, `projects.json` and `report.json` into the appropriate empty
directory and compare file hashes. Never accept an external dump. Keep the seed
checkouts separate from the common measurement checkout. The harness has its own
commit, file digest and working-tree status. Check the original manifest, version
and executable before comparing any timing.

Use Node 24, .NET 10, Playwright Chromium and PostgreSQL 17 with the repository's
locked dependencies. For full-window runtime diagnostics install dotnet-counters 10
in an isolated tool directory under the test scratch directory. Set `HARBOR_COUNTERS`
to its executable. Missing counter samples are unknown. Ensure enough disk space for
both seeds, a fresh restore, WAL, completed backups, diagnostics and the two staged
asset variants. Do not start hosted workflows.

## Run comparisons

The following PowerShell example uses two already verified publish directories.
All three commands write to independent `comparison-*` directories inside the test
scratch folder. Preserve results before cleanup. Large runs may take many minutes.

```powershell
$tests = 'src/Host.Tests/bin/TestRuns'
$env:DOTNET_PROCESSOR_COUNT = '4'
$env:HARBOR_COUNTERS = (Resolve-Path "$tests/tools/dotnet-counters.exe").Path
$rc4 = "$tests/rc4-publish"
$rc5 = "$tests/rc5-publish"
node build/compare-capacity.mjs --paired $rc4 $rc5
node build/compare-capacity.mjs --assets $rc4 $rc5
node build/compare-capacity.mjs --order $rc4 $rc5
```

- **Paired builds.** A is RC.4 and B is RC.5. Run ABBA followed by BAAB.
  The first pair in each block has tracing enabled. The second pair repeats the
  same schedule without tracing, in reverse order. Each trial restores a fresh
  disposable database. Each condition includes one warm-up and three measured
  ten-reader waves. The five conditions cover uncached 90-day idle, backup and
  combined activity, warm 90-day imports and uncached three-year same-project
  combined activity. Compare the direction of the paired differences. Preserve
  every failure and inconclusive overlap. A changed order or later run can still
  affect a tracing comparison.
- **Web assets.** Stage the RC.5 host into new test directories. Overlay the complete
  RC.4 or RC.5 web root, including compressed assets. The RC.5 designer module
  remains available for the host startup check. Compare the manifest and served
  bytes before measurement. Exercise the grouped page in ABBA order for ten readers
  and then one. Record three measured waves per test and one recovery reload.
  A completed 10-reader latency miss remains marked in the result. A failed
  assertion on contents, access or the split request aborts the experiment.
- **Workload order.** On RC.5 compare all 16 baseline conditions with the 20-condition
  schedule including shared work. Both trials use the same order within each mode,
  30 opens per condition and no browser instrumentation. Compare the first eight
  baseline conditions separately from those after the first shared workload.
  The shorter probes cannot replace the three consecutive qualification runs.

To repeat a single comparison use the same environment as the paired runner.

```powershell
$env:HARBOR_DLL = "$rc5/MetricHarbor.dll"
$env:HARBOR_CAPACITY_LABEL = 'rc5'
$env:HARBOR_BROWSER_WAVE = '1'
$env:HARBOR_BACKUP_WAVE = '1'
$env:HARBOR_SHARED_WAVE = '1'
$env:HARBOR_ROUNDS = '3'
$env:HARBOR_REPEATS = '1'
$env:HARBOR_PROBE = 'sentinels'
$env:HARBOR_TRACE = '1'
$env:HARBOR_FIRST_TOUCH = '1'
$env:HARBOR_SCHEDULE_SEED = 'paired-a'
node build/capacity.mjs --reuse
node build/trace-summary.mjs "$tests/capacity-1.1-rc5/report.json"
```

For the additional identity check, set `HARBOR_DISTINCT=1` in this explicit probe.
Ten independent fixture users receive viewer membership through the normal API.
Data corrections still verify a changed reading and restoration of the original.
The background writer resubmits the same rows to preserve deterministic checks.
Use a fresh shell before qualification. The release summarizer rejects diagnostic
reports, even if they have the normal sample size. Diagnostic trials finish with a
per-condition outcome after checked values, ledger reconciliation and completed
workers. Read the outcomes. Process success alone says nothing about latency.
The five-condition probe skips the post-matrix rotation and recovery drill.
The longer order experiment retains both.

## Interpret the traces

The browser init script records the document, script and stylesheet transfer,
fetch call, request start, first byte, headers, response end, JSON delivery, marks,
visibility events, main-thread gaps over 100 ms and animation callbacks. DevTools
reports cumulative script, style and layout work around each navigation. The browser
mark still comes from the original application after drawing and two animation frames.
The probe wraps fetch and animation callbacks and can itself affect timings.
The uninstrumented trial is essential. The API-only replay fetches the same endpoints,
starting the series after publication. The repeated series read includes decoding.
The static comparison fetches HTML, CSS and JavaScript without executing them.
None of these replays is a full navigation.

Warm and uncached telemetry cover each mode beyond the initial 30-second reference
snapshot. The PostgreSQL sampler uses a persistent connection, one-second samples
and statement totals without SQL text. It measures the whole disposable database,
including the sampler. It cannot attribute a database wait to an individual request.
Diagnostic containers enable statement statistics and I/O timing in both comparison
arms. Windows adds scheduler, CPU frequency, process and disk samples where available.
Runtime counters include server response histograms, connection occupancy, thread pool
and GC. A per-wave peak of interval p95 values is a diagnostic only. It differs from
a p95 of all requests in the wave. Empty intervals remain null. Samples can miss short
events or be delayed by host saturation. Browser clock calibration records the smallest
of five round-trip uncertainties at the beginning and end. Use the measured offset
with browser timeOrigin and the wave boundaries when inspecting local traces.

Use the application timer through response start and the database, coordination
and connection timers already supplied on each metadata and series call. Compare
them with browser queue, transfer, decode and frame timings. Database time includes
coordination. On batched snapshot reads the lock timer measures delivery of
the first result. It can include lookup work and network buffering, as described in
[operations](operations.md). Do not sum overlapping durations. Request completion and middleware
histograms are aggregate evidence. No per-request server completion or SQL span is
inferred from them. Use the existing trace ID in matching local logs when available.

Keep raw reports, request-to-trace lookup files, counter CSV files, credentials,
fixture identifiers, absolute paths and initial dumps private. Only share the
allowlisted comparison summary after review. Grouped result files and comparison
directories are local diagnostics. A remote connection alone does not establish
independent hardware or site acceptance.
