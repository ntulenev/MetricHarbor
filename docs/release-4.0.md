# MetricHarbor 4.0.0-rc.9

This candidate introduces [member portfolios](portfolios.md). The latest stable
version is 3.4.0. The sequence also includes [retention and recovery](retention-3.5.md),
[team operations and agent deliveries](team-operations.md) and
[portable standards](templates.md#project-standards).

## What changed in RC.9

- [Project setup](team-operations.md) tracks verified writer receipts separately from configuration.
  Checks last for the current visit. Repeat them after rotating a writer or changing a schema.
- Open a pending count in Operations to inspect that dataset's reporting window. Editors can
  refresh progress. Administrators can queue earlier periods and adjust the rule.
  The mobile checklist gives each feed its own section and the batch ID a full row.
- [Portfolio rates](portfolios.md) show excluded pairs beside project totals and daily readings.
  No complete pairs, zero denominators and measured zero have distinct labels.
- Download fresh writer instructions to use the [offline decision example](../examples/writer-decision.mjs).
  Match the grant ID and batch ID before relying on counts. A replay requires a status check.
- RC.8 and RC.9 share schema 034. Preserve the pre-upgrade backup and matching application and keys.
  See [local verification](implementation.md#full-release-verification) for the release checks.

## What changed in RC.8

- Running totals and rolling averages retain warnings while a partial sum contributes to the result.
  Corrected live readings are recalculated. Existing captured editions keep their original evidence.
- [REST and MCP](api.md) reject more than 50 filter values before deduplication. Use increasing
  dates even for fixed widgets. Put report selections in the URL. Send an empty body or `{}`.
- [Delivery settings](team-operations.md) protect existing assignments against concurrent changes.
  External callers editing an existing assignment must include the last reviewed owner and hours
  in `expected`. Editors get an administrator handoff. Reload open portal tabs after upgrading.
- Portfolios prefer an unmodified source and explain custom calendars, calculations and visibility.
  [Agent validation](api.md) distinguishes a fresh forecast from a replay and returns the live
  schema version. Download updated writer instructions before the next unattended run.
- RC.7 and RC.8 share schema 034. Keep a pre-upgrade backup and matching application and keys.
  Use the [release checklist](implementation.md#full-release-verification) for qualification.

## What changed in RC.7

- Goals and alerts with incomplete sums stay undecided. An open incident remains open until
  complete evidence supports a change. Measured zero still counts.
- Comparisons flag incomplete current or prior values. Review affected captures before publishing.
  Existing editions retain their original evidence. Check the source before relying on old baselines.
- The [query contract](api.md) rejects unsupported options, unknown linked fields and conflicting aliases.
  Validation checks timestamps on accepted replays while the original receipt stays intact.
  OpenAPI describes the visible portfolio definition and source widget.
- The [portfolio](portfolios.md) opens a matching published page at the compared dates.
  Duplicate names have distinct labels. A changed publication requires review.
- Apply migration 034 before starting this version. Back up the database, keys and previous
  application together. Roll back with a matching pre-upgrade backup and image.
  [Delivery settings](team-operations.md) retain ownership with the hourly timer off.
  Check for previously removed owners and reassign ineligible members.
- Worker dispatch timing stays private to the scheduler. The domain no longer depends on JSON attributes.

## What changed in RC.6

- A numeric sum can have a value and still be incomplete. REST and MCP mark affected points with
  `missingSummand: true`. Readers see a warning in the dashboard, chart details, reports and exports.
  Review previously captured editions against the source if completeness matters. An upgrade cannot
  reconstruct missing evidence in old snapshots.
- Published metric reads and previews reject unknown query options and repeated scalar parameters.
  Repeat the same filter key for alternatives. OpenAPI now documents the preconditions for templates
  and review previews. Use the [API guide](api.md) when updating clients.
- The [writer handoff](team-operations.md#agent-deliveries) explains full-row replacement and receipt
  checks against the current schema. A fallback link fixes the dataset. Changing destinations in a new
  import clears the file. Timestamps with a decimal point require fractional digits.
- Portfolio and project controls distinguish matching names by slug. Keyboard users can keep selecting
  projects. A negative weight identifies the affected selection after membership checks. Readers can
  remove it and review the reduced selection before comparing again.
- Reporting rules retain the operator's draft through a conflicting edit or disable. Review the saved
  settings before deciding whether to reapply a draft.
- RC.3 through RC.5 already use schema 033. Retain the matching application, backup and recovery keys.

## What changed in RC.5

- [REST](api.md) rejects query options on import and validation before writing or reserving a receipt.
  Use the JSON mode for append. The writer download distinguishes REST from MCP upserts and includes
  a synthetic envelope. OpenAPI describes discovery results, batch fields and portfolio selection limits.
- [Operations](team-operations.md) lists outstanding reporting periods per dataset. Refresh queue updates
  the latest result and counts together. Leads can verify an accepted receipt against a live writer.
  The CSV wizard displays migration prerequisites only for migrations.
- [Portfolio](portfolios.md) flags partial sums when any matched row lacks its numeric input and
  withholds the combined result. Prepared readings identify the failing selection after authorization.
  Open the source in another tab or retry without the affected project. Narrow screens show the full
  selection and explain invalid dates.
- No migration is required from RC.3 or RC.4. Keep a verified pre-upgrade backup and matching keys.

## What changed in RC.4

- REST refuses unknown batch options and nonpositive schema versions before recording
  a receipt. Omitting the optional mode still means upsert. For append-only work,
  supply the REST mode explicitly and check the validation counts before submitting.
  MCP upserts and REST share receipt and replay rules.
- Portfolio rejects query options on the read endpoint. Supply selection pins, dates
  and confirmation in the request body. The API contract documents discovery paging
  and the required reporting history revision.
- Portfolio keeps the selected order across membership refreshes. The daily view
  marks gaps separately from zero and null. Review each published definition and
  ratio inputs before combining. Leads should describe inclusion rules and weights.
- The [reporting queue](quality.md#following-historical-checks) shows the first monitored
  date and outstanding periods. Project setup separates dashboard publication from
  automation, and standards flag matching definitions on different versions.
- The three backup views use the same local recovery point. Imported packages remain
  identifiable even if both installations have the same project ID. The upgrade
  rehearsal now seeds each earlier ledger using its own schema guard.
- This candidate uses the same schema 033 as RC.3. No new migration is needed
  when moving from RC.3.

## What changed in RC.3

- An active rule now withholds a combined reading for dates before monitoring
  began. Project administrators can [queue earlier periods](quality.md#set-a-reporting-rule)
  for that rule. A changed rule requires another review of earlier coverage.
- [Portfolio totals](portfolios.md) accept recognized quantities or recomputed
  paired ratios. Ambiguous units stay separate. Readers can inspect calculation
  differences and see the direction of signed daily values. Unsupported scope
  fields on the portfolio request return HTTP 400.
- Accepted file rows include unchanged observations. Applying identical data keeps
  delivery timestamps intact. Operators review changed or unknown schema versions
  when repairing a refusal. Editing a manifest clears the previous result.
- An omitted optional field and an explicit null have the same impact on existing
  data. A retry still requires the original payload. A writer’s [failure notice](../examples/validation-notice.mjs)
  can direct a lead to the right dataset even if validation stopped before submission.
- Operations links to the full paginated list of rejected deliveries when a dataset
  reaches the recent failure limit. An unavailable project marks the summary incomplete.

## What changed in RC.2

- Rejected receipts open a manual file workflow pinned to the original dataset.
  The project, schema and rejected batch stay visible through confirmation.
- The portfolio checks the reporting calendar, incomplete findings and queued
  corrections in the same snapshot as the readings. Readers see a provisional
  label without private issue notes.
- REST and MCP count unchanged inputs separately. The service rechecks the
  actual change count on submission. Revalidating an accepted batch ID returns
  the original counts with a valid status.
- Operators can compare distinct keys and accepted rows across up to 50 batches.
  Historical and file receipts without key evidence show an unavailable count.
  Inbox notices identify the dataset and open the relevant issue.

## Operator decisions

- Use a separate lead and a dataset-scoped writer per project. Manage the agent,
  run schedule, retries and credentials outside the portal.
- Review automated batches with more than 25 changed rows manually. New rows
  remain subject to the 1,000-row request limit. This threshold is an initial
  policy for review during the candidate period.
- Choose one destination at a time for standards. The local lead decides which
  definitions and drafts to adopt. Keep the original standard file for reuse.
- Compare up to five projects over a maximum of 731 days. Calculations use
  unfiltered local calendar days. Withhold combined values for incomplete daily
  coverage. Verify disjoint populations from the source systems before opting in.

## Upgrade and rollback

Use the [deployment guide](deployment.md). Back up the installation and keys
before migrating. Migration 032 changes the trigger that queues affected reporting
windows after corrections. Versions 3.6 through 4.0.0-rc.2 use schema 032.
Migration 033 updates file delivery accounting and change detection. It recovers
accepted counts from retained job evidence where possible. Unrecoverable counts
remain unknown. Allow time for this step on installations with long import history.
Retain the previous image and restore a separate pre-upgrade backup when reverting
to 031 or 032. Never change a ledger entry to fit an older binary.

## Reproduce the local checks

Use a disposable Docker environment with PostgreSQL 17, .NET 10 and Node 24.
The predecessor checks also require the matching Git tags and local Git history.

```powershell
npm ci
dotnet restore src/MetricHarbor.slnx
dotnet format src/MetricHarbor.slnx --verify-no-changes --no-restore
npm run typecheck
npm test
node tests/data.mjs
node tests/access.mjs
node tests/workspace.mjs
node tests/upgrade.mjs
node tests/legacy.mjs
npm run test:e2e -- --workers=2
node tests/portfolio-restore.mjs
node tests/decision-restore.mjs
node tests/recovery.mjs
node tests/predecessor.mjs v3.4.0
node tests/predecessor.mjs v4.0.0-rc.1
node tests/predecessor.mjs v4.0.0-rc.2
node tests/predecessor.mjs v4.0.0-rc.3
node tests/predecessor.mjs v4.0.0-rc.4
./build/Test-Standards.ps1
```

The earlier RC.1 predecessor checks can be repeated separately.

```powershell
node tests/predecessor.mjs v3.5.0-rc.1
node tests/predecessor.mjs v3.8.0-rc.1
```

The portfolio scenario checks three synthetic projects. It compares unlike units,
creates a second compatible definition with separate events and verifies 25 + 7 = 32.
A reader lacks access to the third project. Removing a membership invalidates the
open comparison. Removing the last one leaves an empty directory. Portal administration
alone and service credentials give no portfolio access.

The operations check covers five projects, automated corrections through REST and MCP,
duplicate receipt reconciliation and the credential-free writer download. The
standards check applies a file across five private destinations and verifies that
a local schema change remains intact after reloading the same file.

During RC.1 the predecessor rehearsals applied migration 032 from 3.5 and opened
3.8 without extra migrations. They restored the original schemas and checked
their earlier binaries independently.

## RC.1 results

The local run passed type checking, 208 .NET tests, 235 client tests, four routine
integration workflows, the additional data and MCP regression and five focused
browser scenarios. The isolated restore compared 85 observations, two report
editions and two decision revisions. The source stayed unchanged. The restored
installation disabled public links and grants and paused schedules. No production
or local QA data was used.

## RC.2 verification

Type checking, 212 .NET tests, 236 client tests, four routine integration
workflows and the additional data and MCP regression passed. All ten focused
Playwright scenarios passed, including destination safety, replay, permissions,
keyboard navigation and mobile layout. The five-project test also checked the
reader warning and expanded trend at 360 px. All fixtures were synthetic.

### Recovery evidence

The five-project rehearsal used five independent project administrators, five scoped
writers and a shared reader. It delivered 30 initial batches over REST and 30 over
MCP. Each project started with 1,934 observations in 12 datasets. A missing team
withheld the combined result of 2,700. A repair and subsequent one-row agent
correction brought the verified total to 2,710. Two overlapping batches represented
200 accepted inputs and 180 distinct keys.

The isolated restore retained 9,671 observations and 65 receipts across all 60
datasets. The reader saw the corrected total, each lead saw one project and all
five previous writer grants were denied. Reconciliation counts survived the restore.
The source inventory stayed unchanged. Separate checks restored the installation
and two decision revisions with public links disabled and schedules paused.

## RC.3 verification

Type checking, 218 .NET tests, 239 client tests, four routine integration
workflows and the separate REST, MCP and membership checks passed. All 28
focused browser scenarios passed. They covered mobile and keyboard navigation,
chart interactions, agent recovery and adoption of a standard across five
private destinations. The five-project rehearsal also checked positive and
negative bars on opposite sides of zero at a viewport width of 320 pixels.

The 90-day comparison withheld the total until each project had checked the
full period. It then showed 2,700. A missing group withheld the total again.
Repair restored a verified 2,703 and an agent correction brought it to 2,710.
Two additional deliveries switched between REST and MCP. Both counted omitted
and null optional values as unchanged. Reusing an ID with a different payload
still failed.

The isolated restore preserved 9,671 observations, 60 datasets, 10 published
dashboards and 67 receipts across five projects. Each lead could see only their
project. The reader saw 2,710 and all five old writer credentials were denied.
Separate checks restored the full installation and compared 85 observations,
two report editions and two decision revisions. The sources stayed unchanged.

Upgrades from 4.0.0-rc.1 and 4.0.0-rc.2 applied migration 033. The RC.2 check
recovered the accepted count for an unchanged file delivery. Both previous
binaries reopened their separate schema 032 backups. The upgrade from 3.4.0
applied 032 and 033 and the older binary reopened its schema 031 backup.
All data was synthetic. Performance tests were skipped.

## RC.4 verification

The tested code is commit `d1c6160431897e75f3f42b4fe1a7b76c7dad15ac`.
The follow-up commit only records these results. The local run used .NET SDK
10.0.404, Node 24.22.1 and isolated PostgreSQL 17 instances with synthetic data.

- Formatting, type checking and the solution build passed. The compiler controls
  passed under both the .NET CLI and Visual Studio MSBuild.
- All 219 .NET tests, 241 client tests and 51 Chromium scenarios passed. The
  demo, data, access, quality, workspace, report and proposal regressions passed,
  including REST, MCP SDK, replay and cross-project refusal checks.
- With five project leads and five scoped writers, the restored inventory contained
  60 datasets, 9,671 observations, 10 published dashboards and 67 receipts.
  All previous writer grants were denied. The combined reading returned 2,710.
  The restored copy processed a queue of 89 earlier daily periods in three passes.
  The backlog fell to 57, then 25, then zero before verification. The original
  installation inventory stayed unchanged.
- The installation restore reached schema 033 with one replay and zero notification
  attempts. Separate recovery checks covered 85 observations, two report editions,
  two decision revisions and the legacy 1.3.0 full and configuration packages.
- All 28 upgrade paths from 005 through 032 passed. Migration 020 rolled back
  after an interrupted commit. Migration 030 retired legacy links. Upgrades from
  030 or later retained approved revisions. Quarantine removed visitor access.
- The populated 3.4.0 rehearsal applied 032 and 033. RC.1 and RC.2 each applied 033.
  RC.3 required no migration. Each earlier binary reopened its own pre-upgrade backup.
- Three Release publishes from an archive of the tested commit, cleaned between
  builds, produced 78 files each. Only generated endpoint timestamps differed.
  The comparison SHA-256 was
  `8617b9d659ca3063f734260a78e3d7c14c503d24ecfa0f332924c308aa8f39c2`.
  The final staged distribution passed the demo and nine additional browser
  checks covering charts, comparisons, timelines and consistent page reads.

The full regression suite ran once. The repeated publishes checked distribution
consistency. No performance tests, live agent notifications or site acceptance
checks were run.

## RC.5 verification

Three clean build cycles used .NET SDK 10.0.404, Node 24.22.1 and disposable PostgreSQL 17 databases.
The first used `d4c5245`. The second and third used `760ed1a`, which only changed the Operations test.
Each cycle passed 219 .NET tests, 243 client tests, type checking, formatting, the integration suites,
28 migration paths from 005 through 032 and installation recovery. CLI and Visual Studio MSBuild
analyzer controls passed separately.

The final Chromium run passed all 51 tests with two workers. Two earlier runs each passed 50 on the
first attempt. One fixture expected a missing delivery even after the background worker had checked
older data. The test now evaluates the reporting window explicitly. In the next run one public-viewer
host missed its startup deadline. Both cases passed separately and in the final suite with unchanged
timeouts.

- Synthetic writers delivered through REST and MCP for five projects with 60 datasets.
  A partial numeric sum withheld the combined result. Replacing the missing value with zero
  produced 2,699. Restoring the original value returned 2,700.
- The independent restore preserved 9,671 observations, 70 receipts, ten dashboards and the final
  reading of 2,710. All five old grants were refused. Historical checks drained from 89 to 57 to 25
  to zero. The source inventory stayed unchanged.
- The report restore compared 85 observations, two editions and two revisions with credentials revoked,
  links disabled and schedules paused. Each installation recovery reached schema 033 with one replay
  and zero notification attempts. Legacy 1.3.0 full and configuration packages also passed.
- Populated rehearsals applied 032 and 033 from 3.4.0, and 033 from RC.1 and RC.2.
  RC.3 and RC.4 required no new migration. Each previous binary reopened its own pre-upgrade backup.
- Three staged distributions passed the demo and nine browser checks each. All 78 files matched after
  normalizing generated HTTP timestamps. The comparison SHA-256 was
  `5f6d3eba6be0a35b9895c746657b4cd11707a19426c516f41bd395fa33463939`.

The local notification rehearsal checked redaction, retry and deduplication against a loopback receiver.
Performance, live notification delivery and deployment acceptance were outside this run.

## RC.8 verification

Application commit `fe87d6d` passed three complete local candidate cycles. The release
merge adds this record. Each cycle used a clean build with .NET SDK 10.0.404 and Node 24.22.1.

| Check | Cycle 1 | Cycle 2 | Cycle 3 |
| --- | --- | --- | --- |
| .NET tests | 233 | 233 | 233 |
| Client tests | 246 | 246 | 246 |
| Chromium tests | 54 | 54 | 54 |
| Staged application browser checks | 12 | 12 | 12 |
| Migration paths from 005 through 033 | 29 | 29 | 29 |
| Files per staged publish | 78 | 78 | 78 |

The normalized SHA-256 matched in all three publishes after removing generated HTTP timestamps.
The digest was `0d3a34f721c6520dc967820ddef60487faaa828f549cb4bde2e4740b171bd3be`.

- Formatting, type checking, API and MCP contract checks, access, workspace, data, demo,
  quality, report and proposal regressions passed. CLI and Visual Studio analyzer controls
  and the independent cleanup checks passed.
- Each installation recovery reached schema 034, replayed one batch and attempted no notifications.
  Report recovery compared 85 observations, two editions and two decision revisions.
  Public links stayed disabled, schedules paused and old access revoked.
- Each five-project restore retained 60 datasets, 9,671 observations, ten published dashboards
  and 70 receipts. The combined reading remained 2,710. All five old writers were denied.
  Missing daily coverage withheld the combined value until repair restored 1,260.
  The source inventory stayed unchanged.
- The populated 3.4.0 rehearsal applied 032, 033 and 034. RC.7 needed no migration.
  Both previous binaries opened their respective pre-upgrade backups. Both legacy
  1.3.0 package formats restored.

The checks used synthetic data. Performance, external notification delivery, real project
commissioning and deployment acceptance were outside this qualification.

## RC.7 verification

The final application source is `741a9dc`. The release merge also includes this verification record.

- The .NET suite passed 227 tests. All 245 client tests, type checking, formatting, CLI and
  Visual Studio analyzer controls and the cleanup checks passed.
- The regression runs covered demo contracts, scoped REST and MCP access, quality, alerts,
  live views, reports, proposals, data, membership, migration and workspace recovery.
  The final Chromium run passed 53 tests, including the keyboard handoff after an owner lost
  access while the setup screen was open.
- In the synthetic five-project rehearsal all 60 datasets had eligible leads and reporting
  rules with fixed timers disabled. The isolated restore preserved these assignments,
  9,671 observations, ten published dashboards and 70 receipts. The combined reading
  remained 2,710. All five old writers were denied and the source inventory was unchanged.
- The installation recovery reached schema 034, replayed one batch and attempted no notifications.
  The report restore compared 85 observations, two editions and two decision revisions.
  Schedules remained paused, access revoked and public links disabled.
- All 29 migration paths from 005 through 033 passed. The populated 3.4.0 and 4.0.0-rc.6
  upgrades reached 034 and both older binaries reopened their matching pre-upgrade backups.
  Full and configuration-only legacy 1.3.0 packages also restored.
- Three clean publishes of the final code each passed the isolated demo and 11 focused browser
  checks covering chart renderers, comparisons, timelines, page consistency and project setup.
  All 78 files matched after normalizing generated HTTP timestamps. The comparison SHA-256 was
  `b38d70cad900bb7fc557dcfce590fb52eef3dd2793067dcc0e6bdf68e02ec525`.

Verification used local synthetic data. No performance tests, live team deliveries, external
notification tests or production acceptance were performed. Before production use, complete
[commissioning for each project](team-operations.md#commission-five-projects).

## RC.6 verification

Three clean builds of `75e8c62` used .NET SDK 10.0.404, Node 24.22.1 and disposable
PostgreSQL 17 databases. Each cycle passed 219 .NET tests, 244 client tests, type checking,
formatting, integration tests, 52 Chromium tests and 28 migration paths from 005 through 032.
Each installation restore reached schema 033 with one replay and zero notification attempts.
The CLI and Visual Studio MSBuild analyzer controls and the cleanup checks passed separately.

- Each of the three copied distributions passed the demo and nine browser checks. All 78 files
  matched after normalizing generated HTTP timestamps. The comparison SHA-256 was
  `5d974e3ff641a93ea2b1ec0dc85fdcd1f3624d9937072ed2153e7051a5e58a9b`.
- The five-lead rehearsal used five scoped writers, REST and MCP for 60 synthetic datasets.
  Missing numeric input withheld the total. Filling it with zero produced 2,699. Restoring the
  original observation returned 2,700. The mobile dashboard and both APIs flagged the partial sum of 179.
  The inspected point and values table also identified the affected day.
- The independent restore preserved 9,671 observations, 70 receipts, ten dashboards and the
  final reading of 2,710. All five previous writers were denied. The queue drained from 89 to
  57 to 25 to zero. In a separate two-project comparison on the restored copy, a missing team
  delivery passed the monthly rule at 1,257. Daily monitoring withheld the total until repair
  restored 1,260. The source inventory stayed unchanged.
- Report recovery compared 85 observations, two editions and two decision revisions. Access
  was revoked, public links disabled and schedules paused. Both legacy 1.3.0 formats passed.
  Populated upgrades from 3.4.0 applied 032 and 033. RC.1 and RC.2 applied 033. RC.3 through
  RC.5 required no migration. Each predecessor reopened its own pre-upgrade backup.

Complete the [per-project commissioning checks](team-operations.md#commission-five-projects)
with each lead before unattended delivery. The local rehearsals used synthetic identities
and data. They exclude live agent delivery, team notifications and deployment acceptance.

## Before stable promotion

Keep the provisional limit of 25 real changes per automated upsert. A team lead
reviews larger corrections through the file workflow. Each external agent needs
a working alert channel for validation failures. Review weekly and monthly readings
side by side unless they have complete daily coverage. Performance and capacity
checks remain open. No new latency or throughput claim is made for this candidate.
