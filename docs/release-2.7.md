# MetricHarbor 2.7.0-rc.1

The [quality inbox guide](quality.md) covers reporting rules, triage, the REST
contract and an example notification. Existing schedules, published dashboards
and MCP tools keep their behavior. The version appears in the portal and at
`/version`.

## What changed

- **Delivery rules** check calendar days or Monday-based weeks after a grace
  interval. A recent delivery of older data is distinguishable from a missing
  delivery. A text group check and minimum count can detect partial data.
- **Quality inbox** records one issue for each affected reporting period and
  rule version. Editors can acknowledge, assign, comment and inspect the
  receipt and dashboard impact. Corrected data can resolve or reopen one
  period. Replacing the rule retires its outstanding issues.
- **Monitoring** adds a dedicated `monitor` grant for an external notifier.
  Events have stable IDs and a resumable cursor. Internal notes, identities
  and receipts stay private. Existing grants receive no additional access.
  Notification delivery remains the responsibility of the external system.

## Upgrade and rollback

1. Preserve matching binaries, a full database backup, keys and package
   storage. Stop writers. See [deployment and recovery](deployment.md).
2. Run the migrator to schema 023. Migration 021 adds calendar schedules.
   Migration 022 adds issue history, change tracking and deadlines.
   Migration 023 adds the monitor profile and event index. No schedule
   is enabled by default. Keep the existing interval monitor in place.
3. Deploy the portal and its matching assets together. Verify the version
   and check one ordinary publication. In a disposable project, save a
   reporting rule, supply a missing group, choose **Check now** and confirm
   the resolution. Grant monitoring separately when needed.
4. For rollback, stop writes and restore the pre-upgrade snapshot with its
   matching binaries and keys in isolation. Reconcile later changes and
   notifier checkpoints before reopening access. An older binary rejects
   schema 023. Project copy packages omit these operational rules and private
   histories. A full database backup retains them.

## Local verification

The [routine command](implementation.md#current-default) passed with 88 .NET
tests, 71 client tests and two disposable integration workflows. The local
run took 54 seconds. The [data and contract regression](../tests/data.mjs)
also passed against the committed REST and MCP schemas.

The [quality regression](../tests/quality.mjs) follows missing, older and
incomplete deliveries. It covers conflicting edits, replay, restart,
assignment and notes, recovery of one period while another stays active,
cursor continuation, dataset restrictions and revocation. Unit tests cover
daylight saving, exact group names and invalid thresholds.

This candidate used unit and regression integration coverage only.
Browser layouts, load, predecessor upgrades, restore rehearsals and
deployment acceptance remain unverified for this version. The
[2.6 timings](release-2.6.md#capacity-results) describe the earlier build.
Hosted workflows remain disabled.
