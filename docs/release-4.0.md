# MetricHarbor 4.0.0-rc.1

This candidate introduces [member portfolios](portfolios.md). The latest stable
version is 3.4.0. The sequence also includes [retention and recovery](retention-3.5.md),
[team operations and agent deliveries](team-operations.md) and
[portable standards](templates.md#project-standards).

## Operator decisions

- Use a separate lead and a dataset-scoped writer per project. Manage the agent,
  run schedule, retries and credentials outside the portal.
- Review automated batches with more than 25 replacements manually. New rows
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
npm run test:e2e -- tests/e2e/portfolio.spec.js tests/e2e/operations.spec.js tests/e2e/project-setup.spec.js tests/e2e/retention.spec.js tests/e2e/standards.spec.js
node tests/decision-restore.mjs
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

## Candidate results

The local run passed type checking, 208 .NET tests, 235 client tests, four routine
integration workflows, the additional data and MCP regression and five focused
browser scenarios. The isolated restore compared 85 observations, two report
editions and two decision revisions. The source stayed unchanged. The restored
installation disabled public links and grants and paused schedules. No production
or local QA data was used.

## Before stable promotion

Revisit the automatic replacement threshold and confirm the operating process for
weekly or monthly sources that need separate results. Performance and capacity
checks remain open. No new latency or throughput claim is made for this candidate.
