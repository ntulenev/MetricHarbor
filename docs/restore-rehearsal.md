# Rehearse a private installation restore

Use this check before relying on [private report recovery](backups.md#private-report-decisions).
A project package cannot recover report editions or follow-ups. For an installation
restore, keep the matching database backup, application version, issuer settings and
key versions together under operator control.

## Local check

From a clean checkout with Node 24, .NET 10 and Docker running Linux containers, run

```powershell
npm ci
dotnet build src/MetricHarbor.slnx
node tests/decision-restore.mjs
```

The [rehearsal](../tests/decision-restore.mjs) creates a disposable synthetic source
and a second PostgreSQL container on a different loopback port. It accepts no
external database, archive or destination. It seeds a report, correction, private
assignment, active schedule, reader subscription, visitor link and scoped service
grant. It stops the fixture host, records the recovery point, reads a dump into
memory and restores it to the second container. It checks that quarantine refuses
a mismatched database name before applying it to the intended destination.

The host then runs exclusively against the copy. Public viewing stays enabled at
the host level so that an old link returning 404 proves the approval was removed.
The check verifies the signed-in reading, compares the full captured series and
the linked correction, confirms that private decisions are unavailable while the
report is held and reapproves only the original. It compares assignment history
and checks that a reader still cannot access it. At exit, both containers are
removed. The script compares source counts for observations, audit events, grants,
approvals, schedules, editions and decisions before and after the restore.

## Evidence from the 3.5 development check

| Item | Result |
| --- | --- |
| Recovery point in UTC | 2027-01-01 16:32:11.268 |
| Verification finished in UTC | 2027-01-01 16:32:19.138 |
| Elapsed from target provisioning through cleanup and the source check | 7,589 ms |
| Reconciliation | 85 observations across the fixture, two captured editions and two decision revisions |
| Readings | 32 live orders and 20 in each filtered capture |
| Isolation | Old service access and public links refused, schedules paused, original source counts unchanged |

Elapsed time excludes fixture preparation and dump creation. It describes a small
synthetic recovery exercise. It does not establish a production recovery time or
measure dashboard latency.

## Operator checklist for an installation copy

1. Record the approved recovery point, backup identifier, application release,
   schema, key versions and last accepted write. Use a separate destination with
   outbound delivery blocked. Keep all source connections read-only.
2. Restore the selected snapshot to the isolated destination. Verify its name,
   instance and ledger. Apply [quarantine](../src/Persistence/Recovery/quarantine.sql)
   with the restored database name before starting any application or worker.
3. Start the matching release against only the destination. Check exact readings,
   filters, dates, source counts, linked editions and private history. Confirm
   old grants and visitor URLs fail and all review and backup schedules are paused.
4. Review membership and pending work. Reapprove one test report, confirm its
   correction remains held, and check reader and editor access separately.
5. Record finish time, elapsed time, omitted systems and exceptions. Stop on any
   mismatch, keep the copy isolated and preserve the original backup. Destroy
   only the disposable destination after the review. For a real recovery follow
   the [deployment and rollback procedure](deployment.md#recovery-and-rollback).

Production secrets, external identity providers, transport, storage failures and
real operator approvals require separate site validation.
