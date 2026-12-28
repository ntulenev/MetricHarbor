# MetricHarbor 2.0

## Changes for operators

The breaking change is the **project package writer**. Version 2 adds an authenticated encoding
contract and mandatory per-dataset counts of missing and empty cells for each field in a full package.
Verification checks these in addition to row counts, times and exact sums. A 1.x worker cannot verify
a 2.x package. Upgrade every worker with its portal before resuming the queue. Version 2 reads format
1 through the 2.x series. Verify old archives and make replacement backups before upgrading past 2.x.
The v1 REST routes and both MCP audiences remain supported.

1. Pause external deliveries and backup schedules. Drain or cancel work. Record the last accepted
   receipt, publication and verified recovery point. Save PostgreSQL, the corresponding binaries,
   deployment configuration, issuer and secret versions separately.
2. Follow [the isolated restore procedure](deployment.md). The supported starting ledgers are 005–013.
   Verify the source inventory privately. Stop old workers and run the matching migrator once to 014.
   A clean installation uses the same migrator.
3. Deploy the portal and [worker](backups.md) together. Verify the running tag, OIDC, TLS, a viewer
   query, audit, member isolation and revoked grants before admitting writers. Restore schedules only
   after a verified trial copy. Install the [delivery monitor](daily.md) independently of the portal.
4. Verify a fresh full backup, recover it under a new private address, compare exact values and
   review proposed memberships. The clone has a fresh idempotency namespace. External credentials,
   service access and public viewing must be issued separately. Saved views, corrections' undo
   history, operator assignments, schedules and staged files remain local to the source installation.
5. Roll back using a quarantined pre-upgrade database with the matching release and keys. Never
   point older binaries at a newer ledger. Reconcile later receipts separately before resuming writes.

## Changes for teams

- [Settings and access](daily.md) include a stable project identity, name review, reporting preferences,
  field labels, account status, expiring grants and a reviewed batch revoke.
- [Backups](backups.md) can copy one published dashboard with its dependencies or the complete
  published structure into private drafts. A separately authorized full package adds observations
  and revision history. The destination starts with one administrator.
- [CSV deliveries and source migration](migrations.md) support explicit mapping, preview, checkpoints,
  comparison, guarded publication and reversal.
- [Daily operations](daily.md) cover delivery health, reversible numeric corrections, history and draft
  recovery, saved periods, exact-value downloads and personal comparisons.

## Release evidence and boundaries

The automated test fixtures use synthetic projects. [Verification](implementation.md) describes the
build, analyzer controls, upgrade matrix, recovery and browser tests. Local rehearsals cannot certify
an installation's ingress, identity provider, off-site media or notification delivery. Before deploying,
the installation owner must record the acceptable loss window, time to usable service, retention and
cost, test escalation and approve the recovery procedure. No production service level is implied.
