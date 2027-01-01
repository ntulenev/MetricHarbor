# MetricHarbor 4.0.0-rc.2

This candidate introduces [member portfolios](portfolios.md). The latest stable
version is 3.4.0. The sequence also includes [retention and recovery](retention-3.5.md),
[team operations and agent deliveries](team-operations.md) and
[portable standards](templates.md#project-standards).

## What changed since RC.1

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
windows after corrections. Versions 3.6 through this candidate use schema 032.
Retain the previous image and restore a separate pre-upgrade backup if reverting
to 031. Never change a ledger entry to fit an older binary.

## Reproduce the local checks

Use a disposable Docker environment with PostgreSQL 17, .NET 10 and Node 24.
The predecessor checks also require the two Git tags and local Git history.

```powershell
npm ci
npm run typecheck
npm test
node tests/data.mjs
npm run test:e2e -- operations.spec.js portfolio.spec.js workspace.spec.js project-setup.spec.js retention.spec.js standards.spec.js keyboard.spec.js portal.spec.js
node tests/portfolio-restore.mjs
node tests/decision-restore.mjs
node tests/recovery.mjs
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
standards check reuses a file after a reload and verifies that the destination
keeps one metric. The isolated predecessor rehearsals applied migration 032 from
3.5 and opened 3.8 without extra migrations. They restored the original schemas
and checked their earlier binaries independently.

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

## Before stable promotion

Revisit the automatic replacement threshold and confirm the operating process for
weekly or monthly sources that need separate results. Performance and capacity
checks remain open. No new latency or throughput claim is made for this candidate.
