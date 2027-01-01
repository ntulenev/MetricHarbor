# MetricHarbor 3.0 acceptance checklist

**Automated release checks pending.** The RC.4 local performance baseline is accepted. Independent human acceptance is waived for this release. This is a plan for the exact release candidate under review. Unit and
functional regressions alone cannot establish installation recovery, latency or site
acceptance. Arrange each rehearsal separately. Run performance tests only on explicit
request. Use synthetic fixtures, disposable installations and an isolated notification
destination. Keep addresses, credentials, operator names and private evidence out of Git.

For each check, record the candidate tag and commit, image digest, environment, UTC window,
tester, expected and actual results, evidence reference and unresolved risks. Leave
unexecuted, interrupted or insufficiently sampled checks open. Use the
[release contract](release-contract.md) and [roadmap](roadmap-3.0.md#stable-release-decisions)
for promotion decisions.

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

## RC.4 evidence for promotion

Keep each result tied to the same candidate commit and deployment image. Repeat a check after
any change that can affect its outcome.

| Check | Evidence still required |
| --- | --- |
| Populated upgrades | [Supported predecessors](predecessor.md), including the exact deployed build, migrated through 030 with saved views, reports, schedules and private access verified. |
| Restore and rollback | Quarantine, grant reconciliation, restored keys, acceptable loss and elapsed time to resume service. |
| Capacity | [Accepted local baseline](capacity-diagnostics.md#accepted-local-baseline). Retain the four misses and the incomplete overlap result. |
| Release packaging | Three clean verification cycles with retained manifests and matching image, version and published assets. |
| Independent use (waived) | Reader, editor, administrator and operator sign-off using the intended identity provider, actual devices and deployment. |

For the reader session include a correction after the original expires and a withdrawn
draft export with an editor. Ask an administrator to compare the preview's sample with a
signed-out download before changing the publication. Inspect a subpixel category with
the keyboard, a touch screen and 200% zoom in both themes.

## Installation and recovery · open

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
  by condition. Document every miss and blocker. **3 s and 7 s** are possible exceptions
  requiring evidence and an explicit decision for the affected workload. Preserve the
  original thresholds and results.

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

Keep independent site sign-off separate from local results. Resolve data discrepancies,
unintended access, failed recovery and outstanding release decisions before stable promotion.
