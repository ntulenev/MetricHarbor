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

## Capacity and recovery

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
