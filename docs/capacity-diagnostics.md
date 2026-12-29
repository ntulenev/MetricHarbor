# Comparing local dashboard latency

These experiments use the local test issuer, disposable PostgreSQL containers and a
Playwright browser. They change no portal, database migration or API code. Run them
sequentially on an idle host. Keep build jobs, other test suites and unrelated load
off the measurement machine. Record the power settings, effective CPU allocation,
available RAM, Docker VM and storage configuration. Reuse fixed server resources
when switching to the [separate browser profile](operations.md#measuring-published-pages).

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
coordination. Do not sum overlapping durations. Request completion and middleware
histograms are aggregate evidence. No per-request server completion or SQL span is
inferred from them. Use the existing trace ID in matching local logs when available.

Keep raw reports, request-to-trace lookup files, counter CSV files, credentials,
fixture identifiers, absolute paths and initial dumps private. Only share the
allowlisted comparison summary after review. Grouped result files and comparison
directories are local diagnostics. A remote connection alone does not establish
independent hardware or site acceptance.
