# MetricHarbor 3.0 acceptance checklist

This record covers the local 3.0.0 build with synthetic projects, disposable PostgreSQL 17
databases and a test identity provider. The RC.4 baseline is accepted for local performance.
Independent human acceptance was waived. No customer installation was exercised.

## Automated coverage of the original project requirements

| Requirement | Evidence to inspect |
| --- | --- |
| A1 · Two independent projects | [Portal workflow](../tests/e2e/portal.spec.js) creates two projects, datasets, a shared metric code with different units and separate dashboards in a running portal. |
| A2 · Access boundaries | [Access](../tests/access.mjs), [service access](../tests/demo.mjs), [visitor projection](../tests/public-access.mjs) and [concurrent member reads](../src/Host.Tests/DashboardReadTests.cs) cover foreign identifiers, revoked access, private state and public revisions. |
| A3 · Administrative continuity | [Concurrent membership tests](../tests/access.mjs) check competing changes, ownership transfer and final administrator protection. |
| A4 · Delivery integrity | [Data](../tests/data.mjs) and [quality](../tests/quality.mjs) exercise replay, refusal, correction, transaction boundaries and restart. |
| A5 · Calculation parity | [Demo](../tests/demo.mjs) and [browser](../tests/e2e/portal.spec.js) compare REST, MCP and rendered readings for the same dates, including north 20, total 25, corrected 27 and restored 25. |
| A6 · Publication boundaries | [Browser workflow](../tests/e2e/portal.spec.js) checks independent readers, stale edits, the published revision and restart. [Reports](../tests/reports.mjs) cover immutable captures, corrections and withdrawal. |
| A7 · Repeatability | [Candidate cycles](../build/Test-Candidate.ps1) check clean builds, both renderers, analyzer enforcement, published file manifests and [cleanup](../build/Test-Clean.ps1). Run [negative build controls](../build/Test-Standards.ps1) separately. |

## Release verification

All three clean cycles passed on application commit `e6472ed` with .NET SDK 10.0.404
and Node 24.22.1. Later packaging and documentation changes left the application,
client and Helm sources unchanged. The Docker packaging fix was verified separately
on `b952f2b`. The functional checks used synthetic data on this machine.

| Checks in each cycle | Result |
| --- | --- |
| Solution build, formatting and client type checking | Passed |
| .NET and browser-independent client tests | 185 and 188 passed |
| Access, workspace, data, demo, quality, reports and proposals | Passed |
| Schema upgrades, interrupted transaction and full restore | Passed |
| Chromium on the development host | 32 passed |
| Demo and selected Chromium checks on the published host | Demo and 9 browser checks passed |
| Published files | 76 per cycle, including all 24 web assets |

The three raw manifests differ only in the SDK-generated endpoint file. The
[comparison procedure](implementation.md#full-release-verification) normalizes its
Last-Modified values. All three SHA-256 comparison digests were
`c972f742be8bc0c8da54ffbf1ca82281f9a2f27f38e5f5c3cc6d2bcd2aca3a02`.
All three web asset sets matched the publish used for the container comparison.
The explicit cleanup controls passed. The [README gallery](../README.md#portal-screenshots)
uses the synthetic release build.

## Build controls

The [analyzer controls](../build/Test-Standards.ps1) passed with both the .NET CLI and
Visual Studio MSBuild. The build had zero warnings and errors. The formatter reported
duplicate Markdown inputs for the analyzer change logs because both the analyzer project
and its package register them. The diagnostic run found no changes across 365 files.
The redundant project entries remain a tooling cleanup item.

## Local upgrade and recovery results

The [six populated rehearsals](predecessor.md) applied the complete chain through 030.
Each started the tagged binary, verified the upgrade, restored an independent dump
and read from the previous version with sharing disabled.

| From | Original schema | Additional state checked | Rollback interval |
| --- | ---: | --- | ---: |
| 2.12.1 | 024 | Staged file, submitted batch, active and revoked access | 8.21 s |
| 2.13.0-rc.1 | 026 | Metric watch | 13.68 s |
| 2.13.0-rc.2 | 026 | Metric watch | 7.18 s |
| 2.14.0-rc.1 | 027 | Reader default and shared team view | 7.39 s |
| 2.15.0-rc.1 | 028 | Approved edition and linked correction | 10.16 s |
| 2.16.0-rc.1 | 029 | Scheduled review and reader subscription | 18.48 s |

Fifteen additional compatibility checks covered the stable 2.0.0, 2.1.0, 2.2.0 and
2.12.0 tags, 2.3.0-rc.6, the first candidates for 2.4 through 2.12 and 2.11.0-rc.2.
Each added seven orders to the earlier demo, verified a total of 32 after upgrade and
reopened the isolated restoration. The six cases in the table also exercise the richer
version-specific state described above.

The final interval includes an injected failure during migration 030. The original
ledger remained at 029. Both rollback and forward recovery from separate copies passed.
A separate version 1.3.0 project archive test restored both full and configuration-only
copies. The release rehearsal also checks concurrent migrators from schemas 005–029
and cancels migration 020 to check transactional rollback.

A full 3.0.0 restore matched all 50 inventory entries before quarantine. The newest
committed write in the snapshot was 3.314 s old at the simulated outage. A reader
signed in and read the reconciled data **21.149 s** after the outage started. One
batch was replayed and the fixture observed zero outbound notification attempts.
The small synthetic archive and test issuer limit the scope of these timings.

## Container and installation

The local release image ran as a non-root user. Its Docker image ID was
`sha256:8959a05ce74b5717644909f2c14d4460e76ba2808a1cfd7b3196c21da0cd3684`.
This identifies the tested local build. No image was published to a registry. The [image check](../build/verify-image.mjs)
matched 24 published assets, including both compressed formats after decoding.
It rejected an earlier image built without the shared JavaScript configuration.
The corrected Dockerfile includes that configuration. The disposable Kubernetes
rehearsal verified a clean installation, restricted runtime privileges, HTTPS sign-in,
protected resource metadata, key persistence and fresh sign-in after upgrade and
rollback. The two configuration changes took 15.04 s and 9.65 s including sign-in.
They used the same schema throughout. A database downgrade requires restoring the
matching backup as described in the [rollback guide](deployment.md#recovery-and-rollback).

## Installation checklist for operators

Use the following checks on a separate copy before a site rollout. Record the exact
image, database and issuer versions, UTC window, backup cutoff and observed results.
Keep addresses, credentials and identifying records outside Git.

For the reader session include a correction after the original expires and a withdrawn
draft export with an editor. Ask an administrator to compare the preview's sample with a
signed-out download before changing the publication. Inspect a subpixel category with
the keyboard, a touch screen and 200% zoom in both themes.

### Installation and recovery

- [ ] Verify the actual 2.12.1 installation and the documented intermediate 2.x candidates,
  including the final deployed 2.x build. Record the starting image, migration chain and
  populated state. Check publications, pending writes, active and revoked grants, views,
  editions, schedules, subscriptions and old public links where supported.
- [ ] Apply [cutover controls](public-sharing.md#before-cutover). Rehearse on separate copies.
  Keep visitor traffic, outbound delivery and recurring work isolated. Preserve the matching
  pre-upgrade database, keys, settings, issuer configuration and application image.
  Verify readiness, ledger 030, old-link retirement and refusal of public v1 requests.
- [ ] Rehearse [rollback and forward recovery](deployment.md#recovery-and-rollback).
  Record the outage start and latest recoverable committed write. Compare inventory,
  audit history, exact readings, memberships and sequence state before quarantine.
  Apply the guarded quarantine script to the isolated restore. Verify public links and
  active grants are retired, withdrawn access stays revoked, scheduled work remains
  paused, restored reports require approval and no automatic publication or delivery occurs.
- [ ] Reconcile pending batches, subsequent writes, corrections, account changes and withdrawals.
  Verify an authorized reader can sign in to the isolated host and read the reconciled data.
  Record service-ready time, lost writes and discrepancies. Check daily off-volume backups,
  **at most 24 hours of data loss** and **recovery within 60 minutes**. Keep the original
  installation available until authorized reconciliation. Retain the matching earlier
  ledger and keep sharing off on a 2.x rollback.

## Capacity · accepted local baseline, future runs by explicit request

The [RC.4 reference](capacity-diagnostics.md#accepted-local-baseline) retains all 28 populations,
including four misses and one insufficient overlap. The stable release reused this evidence.
The following instructions apply to future performance runs.

Use the [local usage matrix](capacity-diagnostics.md#local-usage-matrix) on a disposable
restore. Confirm 10 projects, 150 dashboard catalog entries and 3,288,000 observations
over three years. Check one KPI and seven plots per measured dashboard. The history
workload reads two years from this dataset. Dates are UTC with the last day excluded.

| Selection | Signed-in viewers | Opens per cache setting | p95 data | p95 visible plots |
| --- | --- | --- | --- | --- |
| Quarter, 2026-01-01 to 2026-04-01 | 10 together | 30 | ≤ 2 s | ≤ 2 s |
| Same quarter, peak | 25 together | 75 per load | ≤ 2 s | ≤ 2 s |
| Same quarter, staggered | 25 over 5 s | 75 per load | ≤ 2 s | ≤ 2 s |
| History, 2027-01-01 to 2029-01-01 | 1 serial | 30 | ≤ 5 s | ≤ 5 s |
| Mixed peak, quarter population | 24 with 1 history | 480 | ≤ 2 s | ≤ 2 s |
| Mixed peak, history population | 1 with 24 quarter | 20 | ≤ 5 s | ≤ 5 s |

- [ ] Record cold starts separately from warm samples. Repeat with the series cache enabled
  and bypassed on separate host starts. A series-cache bypass leaves other caches intact.
  Exclude the warm-up wave. Measure each population separately from navigation start to
  `harbor-data` and `harbor-plots`.
- [ ] Exercise each 25-reader quarter condition alone, with imports, with backup, with both,
  and with both on one project. Verify full-width synchronized waves and at least ten
  actual background overlaps where required. Check concurrent imports and backup during
  capture. Measure scheduled reviews and alerts separately for interference.
- [ ] Check versions, publication, dates, units and exact totals. Investigate errors and
  incomplete workload coverage before interpreting latency. Retain samples, overlap
  counts, queue and lock waits, query and rendering breakdowns, and nearest-rank p95
  by condition. Document every miss and blocker. Compare the two timing series
  against the fixed reference and preserve the original goals and raw results.

## Independent site acceptance · waived for 3.0

- [ ] Verify release assets, image digest, three clean verification cycles and the same
  SemVer in the portal and `/version`. Test sign-in through the site's external redirect,
  sign-out and restart. Confirm the deployment uses one replica and persistent keys.
- [ ] Configure two independent projects through the UI. Compare the same authorized
  selection in the UI, REST and Client MCP. For 2028-02-29, check North 12 + 8 = 20,
  South 5 and total 25. Correct 8 to 10 for 22 and 27, then restore. Exercise missing
  groups, gaps and measured zero, replay, conflicts, grant revocation and isolation.
- [ ] Have a reader open a saved view and identify live versus captured values. Check Back,
  reload, a stale default, an unavailable view service, corrections, CSV and an expired
  original edition. Have an editor repair a view, publish, inspect a scheduled draft,
  explain incomplete coverage and verify opt-in and opt-out. Use a controlled destination
  to check alert delivery, retries and revocation without contacting real recipients.
- [ ] Review both themes on wide and narrow screens, at 200% zoom, with keyboard, pointer
  and touch. Check legend identity, long dates, category inspection, accessible values,
  controls and report comparisons. Record device, browser and affected page for any defect.
- [ ] Have an administrator complete the [migration worksheet](public-sharing.md#migration-worksheet)
  and predict each visitor's access. Check installation sharing off and on. Approve only
  **Summary** alongside **Operations**, then add **Planning**. In a separate signed-out
  session verify only approved data, choices, links and exports are visible. Check stale
  and cached addresses, replacement, rotation, withdrawal and the next request after
  revocation. Verify signed-in readers retain their normal permissions.

Keep site results separate from local evidence. Address any discrepancies, unintended
access or failed recovery before serving traffic.
