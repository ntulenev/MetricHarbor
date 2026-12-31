# MetricHarbor 2.14.0-rc.1

[Saved views](live-views.md) keep personal and shared selections across devices. A
reader may create personal views and favorites. Editors and administrators manage
shared views. Each open checks the current publication and membership.

## Upgrade and rollback

Apply migration 027 before deploying the matching web client and server. Grant
the runtime role read and write access to the new tables. Browser-local selections
remain local until imported deliberately. Team view links never grant access.
Treat stored selections as project data when handling database backups. Restore
the pre-upgrade database and matching application to undo the migration. Isolate
outbound delivery and review access before resuming writes.

## Verification scope

The candidate uses local unit and regression integration checks with synthetic
fixtures. Browser acceptance, performance and recovery remain separate checks.
