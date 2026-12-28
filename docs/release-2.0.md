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

### Candidate checks

The [second candidate](https://github.com/ntulenev/MetricHarbor/actions/runs/52254943745)
passed the Windows controls and Linux verification, including three clean cycles. Each cycle exercised
all seven Chromium scenarios, populated upgrades, worker restart, cross-installation recovery,
REST and MCP, contract snapshots, client tests and a separate published host. Cycle inventories under
`src` were 1,791 files each and 134,021,688, 134,021,687 and 134,021,617 bytes respectively.

The first candidate's third cycle failed the invalid-origin startup test. The replacement asserts
the validation exception directly from the startup task and checks the options type.
The stable commit changes version declarations and documentation. Performance checks run separately
from the functional suite and have outstanding limits below.

### Installation rehearsal

A disposable kind cluster running Kubernetes 1.34.0 and Helm 3.18.6 installed the v2.0.0 build with
PostgreSQL 17 and a synthetic HTTPS identity provider. The chart lint, runtime role checks, Helm
test and sign-in passed. The configuration upgrade through fresh sign-in took 20,219 ms. Rollback
through fresh sign-in took 12,920 ms. The full script took 247,401 ms. The local portal image ID was
`sha256:ca806eba1930642bd6ae3120a98f428265dcd3b5745c8d82286b192b55b4f55e`.
This drill used loopback addresses and disposable credentials. Validate external routing, certificate
trust, alert delivery, backup media and recovery agreements on the actual installation.

### Capacity and recovery

**The local latency gate failed in both profiles.** All 2,480 timed page opens completed with
the expected values. The ten-browser profile exceeded two seconds for 90 days in every condition.
In the mixed profile, the default cache kept the combined p95 within both targets. The browser
subset exceeded two seconds for 90 days with caching enabled. With caching off and imports active,
three-year results exceeded five seconds. No result here establishes production capacity.

[Measurements](capacity-2.0.0.json) are from the same Windows laptop running PostgreSQL 17 in Docker,
the Release host and Chromium. Each dashboard contained eight widgets. The mixed profile uses one
browser and nine API clients for 300 opens per condition. The ten-browser check uses one wave per
condition, so its nearest-rank p95 is the slowest of ten opens. Only the ten-browser import cases
also run a full project backup. The two profiles therefore measure different workloads.
The cache column refers to application aggregates. PostgreSQL and OS caches remain available.

Times are p95 milliseconds, except the last column which measures one backup end to end.
Bold timings exceeded the corresponding 2,000 or 5,000 ms target.

| Cache | Range | Writes | Mixed | Mixed browser | Ten browsers | Backup ms |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| Off | 90 days | Idle | 1349 | 1754 | **3674** | — |
| Off | 90 days | Imports | 1009 | 1380 | **5021** | 34424 |
| Off | 3 years | Idle | 2779 | 4267 | 3968 | — |
| Off | 3 years | Imports | **7243** | **8942** | 4977 | 28158 |
| On | 90 days | Idle | 1886 | **2965** | **2899** | — |
| On | 90 days | Imports | 1392 | **2127** | **3107** | 17261 |
| On | 3 years | Idle | 1278 | 2030 | 2510 | — |
| On | 3 years | Imports | 924 | 1344 | 3428 | 19915 |

The ten-browser run's first page after restart took 1,069 ms without the cache and 707 ms with it.
The 3,300 batches loaded 3,288,000 observations across 150 datasets and ten projects in 759.6 seconds.
Replaying them took 72.2 seconds. Both passes reconciled to 34,524,000 units. The final correction
fixture intentionally added one observation worth one unit. Both profiles reconciled again.

- The logical PostgreSQL dump took 33.6 seconds. Restoring it before the ten-browser run took
  68.4 seconds. This excludes application, identity and operator readiness.
- Four concurrent project snapshots each covered 328,801 observations. Queue delays ranged from
  0.58 to 1.15 seconds. The last package was 148,389,199 bytes.
  Verification took 81.6 seconds. A separate private restore through the first correct REST read
  took 85.5 seconds and returned 15 dashboards. The project had no receipt timestamped after the
  cutoff in this drill. That observation does not guarantee zero data loss.
- The largest recorded database size was about 1.51 GiB. Sampled WAL directory size reached
  1 GiB. The cumulative temporary byte counter reached about 402 MiB. These are sample readings.
  Collect continuous storage and worker resource measurements on the target installation.

Before sizing a deployment, repeat the [protocol](operations.md#reproducing-the-capacity-check)
with the intended CPU and memory limits and a separate load generator. Compare browser render
times with API times. Keep the 90-day and three-year targets unchanged.
