# MetricHarbor 2.1

## Using 2.1

- [Read charts](daily.md#reading-charts) with mouse, touch or keyboard. Compare exact sums
  and thresholds without converting missing values to zero. CSV downloads preserve signed
  decimals, missing groups and separate page and widget filters.
- Recover a publication into a new draft after reviewing its bindings, filters and layout.
  Navigation follows the published name. Project activity uses the chosen display time zone.
- Review historical observations by row, date, batch or field value. Corrections retain the
  earlier schema version for undo. Review grant revocation and scheduled backup eligibility.
- Stage a reviewed file by ordered chunks. Migration approval compares every original timestamp
  and field value, including multiplicity. A changed source requires another verified backup.
- [Workspace operations](api.md#workspace-operations) have individual request and response
  definitions in OpenAPI. The portal combines larger published pages into a single series request.

## Correction and verification record

The table maps the 2.0 review findings to the changes on main. The intermediate
tags identify where a change first landed. Use the final tag for an installation.

| Review | First tag | Change and evidence |
| --- | --- | --- |
| 1–6 | v2.0.1 | [Recovery](backups.md) separates verified local full copies from foreign imports and templates. [Worker tests](../tests/workspace.mjs) cover an unavailable store, failed verification, scheduled verification and interrupted expiry. The worker stages encrypted data on local disk. |
| 7–13 | v2.0.2 | [Delivery and migration](migrations.md) bind staging to the preview and reconcile all source rows. [Migration tests](../tests/migrate-source.mjs) reject balanced totals with different records, stale state and altered chunks. They check replay, abandonment and reversal. |
| 14–15, 18–19, 22 | v2.0.3 | [Corrections and reporting](daily.md) preserve schema versions, exact amounts, missing data and filter provenance. Check paged history, signed CSV values and comparison thresholds. |
| 16–17, 20–21 | v2.0.4 | Published destinations use published names. [Browser tests](../tests/e2e/workspace.spec.js) exercise settings conflicts and publication recovery. [Access tests](../tests/access.mjs) exercise grants and role changes. |
| 23–25 | v2.0.5 | [Workspace contracts](api.md#workspace-operations) use typed commands. [Control builds](../build/Test-Standards.ps1) check the build rules. The final build also rejects raw UUIDs in application ports. |
| 28–30 | v2.0.6 | A combined query reads up to 16 widgets against one publication. The [workload](#reference-workload) separates request and browser timings and checks the restored project. |
| 26–27 | v2.0.7 | [Compatibility tests](implementation.md#acceptance-coverage) run the old binaries and the current migrator against isolated installations. The final build adds the refreshed portal gallery. |
| Chart review | v2.1.0-rc.1 | [Browser checks](../tests/e2e/harbour.spec.js) cover the two themes, direct series names, legend controls and pointer and keyboard readings. The final build also preserves category suffixes on small screens and checks a single filtered bar series. |

### Boundaries

- Workspace commands validate domain inputs before persistence. SQL still checks
  transitions that depend on locked rows. The result interface exposes common receipt
  fields. Report-specific columns remain projections, including open-ended dataset fields.
- A project copy does not reissue grants. Templates contain no roster. Operators must
  provision and monitor the spool, durable mount and independent installation backup.
  Test a storage interruption at the site's maximum package size and rehearse retention
  across the full 30-day window.
- Migration requires a write pause. A failed comparison can be abandoned and restarted
  with a fresh target. Automatic catch-up, lossy conversions and undoing subsequent
  writes are outside this workflow.
- Browser checks use Chromium. Touch emulation, both themes and narrow viewports
  exercise the main chart interactions. Validate assistive technology and other
  browsers used at the installation.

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

## Reference workload

The [GitHub run](https://github.com/ntulenev/MetricHarbor/actions/runs/52270705341)
on v2.1.0-rc.1 had 2 logical processors and met **3 of 8** latency targets.
The local run on v2.1.0 had 12 logical processors and met **2 of 8**.
Both used the same workload. The final build includes adjustments for chart labels
and workspace validation. Neither run used an independent browser host.

Each run seeded 3,288,000 observations in 150 datasets. Three waves of ten Chromium
contexts opened each dashboard condition, for 240 timed views. Each view checked a
KPI and seven chart sums. All matched. Tables were opened for validation after
the last timed view in a wave. The application cache was on or off as indicated.
PostgreSQL and operating-system caches stayed available. Import conditions also
queued a full project export.

Times below are p95 milliseconds. **Bold page times exceed** 2,000 ms for 90 days
or 5,000 ms for three years. Series time measures the combined HTTP request inside
each page. Percentiles are calculated independently and cannot be added.

| Range | Cache | Activity | GitHub page | GitHub series | Local page | Local series |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| 90 days | Off | Idle | **2,848** | 490 | **3,375** | 1,816 |
| 90 days | Off | Import and backup | **4,263** | 535 | **2,618** | 1,073 |
| Three years | Off | Idle | 4,093 | 2,369 | **17,636** | 8,951 |
| Three years | Off | Import and backup | **5,782** | 3,184 | **16,486** | 8,343 |
| 90 days | On | Idle | **2,475** | 128 | **11,910** | 6,062 |
| 90 days | On | Import and backup | **4,097** | 445 | **11,912** | 4,121 |
| Three years | On | Idle | 2,551 | 83 | 3,415 | 1,063 |
| Three years | On | Import and backup | 4,097 | 233 | 3,137 | 1,509 |

| Measurement | GitHub | Local |
| --- | ---: | ---: |
| Ingest, rows/s | 15,542 | 11,733 |
| Replay, rows/s | 199,527 | 125,905 |
| Verify last backup, seconds | 32.675 | 85.919 |
| Restore private copy and query, seconds | 32.191 | 56.714 |
| Batches accepted after cutoff | 2 | 1 |

Verification and restoration were timed separately. The restore check read 15
dashboards and verified a daily total of 210. Later batches can include repeated
values. Reconcile receipts before reopening an installation. The local seed shared
resources with other checks. These runs differ in hardware, build and host activity.
They do not isolate the effect of a single code change.

The [GitHub summary](capacity-2.1.0-rc.1.json) and [local summary](capacity-2.1.0.json)
include the individual waves, uploads, WAL, queue and backup times. Series start is
relative to browser navigation. The remainder includes browser work and test overhead.
For instance, on the runner the warm 90-day idle request took 128 ms at p95 while
the full page took 2,475 ms. The uncached three-year request during imports took
3,184 ms at p95. Measure both server and browser demand when sizing the host.

Both runs failed the latency assertion. The local warm 90-day views took longer
than the corresponding uncached views. During that part of the run the first
page following restart took 3,977 ms, compared with 703 ms at the start of
uncached testing. The runs used a fixed order on shared hosts. Alternate that
order on controlled hardware before attributing the difference to caching.

Repeat the [workload](operations.md#measuring-published-pages) with a separate
generator, the deployment's storage and a representative mix of groups, filters,
shared projects and long tables. These measurements cover ungrouped sums. They
cannot establish sustained throughput, peak disk space or installation recovery time.
