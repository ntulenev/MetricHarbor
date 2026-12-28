# MetricHarbor 2.1

## Upgrade from 2.0

Schema 017 includes the recovery safeguards in 015, migration reconciliation in 016
and reversible observation schema changes in 017. Deploy matching portal and worker
versions. Format 2 remains the writer format. Keep the key and binaries for every
retained package. The v1 REST and MCP routes still use their existing addresses.

1. Pause producers, schedules and workers. Finish or cancel in-flight uploads. A legacy
   partial upload lacks a reviewed chunk manifest and needs a fresh preview and staging.
   Record the last acknowledged batch, project inventory, row counts, sums and publications.
2. Save an installation dump, deployment settings and key references. Restore and verify
   on an isolated database. Keep the old image available. Follow [deployment](deployment.md)
   for quarantine and credential rotation. Never downgrade a migrated database in place.
3. Run the new migrator once, confirm schema 017 and verify readiness. Start the portal
   privately, sign in again and check the displayed version, settings, dashboard and
   last accepted receipt. Reconfirm project roles before restoring external access.
4. Start the worker. Take and verify a new local full backup before migrations or expiry.
   Older packages lack the per-source watermark. See [backups](backups.md) and
   [migration checks](migrations.md). Re-enable deliveries after matching inventory.
5. For rollback, stop new traffic and workers. Preserve newly accepted writes, restore
   the pre-upgrade dump privately and use the exact previous image, keys and issuer.
   Replay later accepted data with the original batch identities and reconcile results
   before reopening. [Recovery](deployment.md) covers the restoration sequence.

## Release evidence and operator decisions

The compatibility checks use disposable PostgreSQL instances. One restores full and
configuration packages made by the tagged 1.3 worker. Another publishes the actual
2.0 code, adds a known delivery and checks the same dashboard and leap-day total
after upgrading and again after restoring the old database and restarting the old
binary. The restored installation keeps external access disabled.

For each deployment, record the responsible operator, approved maintenance window,
maximum data loss, measured time to first authenticated usable dashboard, key rotation
test, alert route and acknowledgement time. Include peak WAL, backup and scratch
storage, retention cost and a capacity run on representative hardware. Record
authorization to reopen public links and integrations. Synthetic CI cannot supply
these approvals or establish production latency. See [workload](operations.md)
and [verification](implementation.md) for reproduction.
