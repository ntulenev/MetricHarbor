# MetricHarbor 3.4.0-rc.1

This candidate adds [follow-ups on report readings](report-editions.md#follow-up-on-a-reading).
The latest stable release is [3.3.0](release-3.3.md).

## What changed

| Phase | Branch | Result |
| --- | --- | --- |
| 1 | `feature/report-decisions` | A decision points to a specific project, edition, widget and row in the saved series. An original and a correction keep separate histories. |
| 2 | `feature/decision-assignments` | Editors and administrators can link a quality issue, assign a member and deadline, reassign, release, close and reopen work. Each revision records the actor and time. |
| 3 | `feature/report-follow-ups` | **Reports → Follow-ups** filters by edition, owner, due date and status. **Open reading** shows the captured value, group and history. |
| 4 | `feature/decision-lifecycle` | Regression checks cover simultaneous edits, departed owners, project isolation, archive, withdrawal, source removal, expiry and cleanup. |

## Privacy and retention

Follow-ups are shared by project administrators and editors. They remain outside
reader accounts, visitor links, service grants, exported readings and notification
feeds. Review assignments in the queue. Linking an existing issue leaves its
operational state and owner under the Quality inbox workflow.

The deadline is an inclusive calendar date. Unassigning clears it. Closing retains
the owner and deadline for reopening. A decision's note and source are permanent
for that edition. Record a separate decision to supersede a previous one.
See the [API guide](api.md#report-follow-ups) for access and concurrency rules.

## Upgrade and rollback

Use the matching application and Helm versions. Migration 031 adds one table
for decision revisions and its indexes. Existing editions keep their saved values.
Back up the full installation before upgrading. An older host expects its original
ledger. To roll back, restore the pre-upgrade backup and matching image together
and reconcile subsequent writes. Follow [deployment guidance](deployment.md)
and [private decision recovery](backups.md#private-report-decisions).

## Candidate checks

Type checking, 193 .NET tests, 228 client tests and all four standard integration
workflows passed with synthetic fixtures and disposable PostgreSQL databases.
The report regression covers the new queue contract and an assignment race where
one editor succeeds and the other receives a stale revision. It verifies the
original value stays at 20 while the correction reads 22. Withdrawing the original
hides its work and keeps the independent correction available.

Browser, performance, deployment and populated [upgrade and restore rehearsals](predecessor.md)
remain outside this run. Before stable promotion, walk through the queue with a keyboard
and on narrow screens, then verify quarantine and reapproval on a restored copy.
