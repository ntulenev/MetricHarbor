# 3.5.0-rc.1 · Retention and recovery

**Keep the limit at 200 unexpired editions per project for 365 days.** A full
catalog and narrow searches returned the expected entries in the functional
checks. Catalog latency and the effect of increasing retention remain unmeasured.
The [accepted dashboard baseline](capacity-diagnostics.md#accepted-local-baseline)
still applies to its original workloads.

## Review order

These branches build on [3.4.0](release-3.4.md) in order. The fourth includes
all four changes. This candidate uses schema 031. It also includes optional company
branding. Schedule previews use server dispatch times and identify similarly named
views. Package history records selected dashboards and checks expiry again on
return. The restore rehearsal checks the original content, operators and schedules.

| Phase | Branch | What to check |
| --- | --- | --- |
| 1 | `feature/3.5-report-capacity` | In **Project health → Report reviews → Schedules**, reconcile occupied slots with the [forecast](report-editions.md#schedule-capacity-and-recovery). Check when the first conflict occurs and whether pausing one view avoids it. |
| 2 | `feature/3.5-backup-coverage` | In the [backup center](backups.md), compare full and configuration packages. Check the source cutoff, most recent successful verification, any later failure and the excluded content. |
| 3 | `feature/3.5-restore-rehearsal` | Follow the [isolated restore rehearsal](restore-rehearsal.md). Compare captured readings, correction and private history. Confirm old links and grants fail and schedules remain paused. |
| 4 | `feature/3.5-catalog-decision` | Verify that a full catalog is complete and narrow searches stay exact. Keep the limit in place pending measurement. |

Retired pages can still occupy space while their reports are absent from search.
Corrections are included once under their current status. The forecast assumes
no extra manual captures. A pause preview leaves the schedule unchanged.

## Functional checks

With Node 24, .NET 10 and Docker running Linux containers, use a local checkout.

```powershell
npm ci
npm test
node tests/catalog-capacity.mjs --verify
```

The regression suite checks pagination when capture times tie, concurrent requests
for the last slot, hidden pages, expiration and replacement. The additional
[fixture](../tests/catalog-capacity.mjs) creates one synthetic publication and
copies it within a disposable database to fill all 200 slots. It checks a reader's
full result, first and last pages of 20, exact identifier search and empty search
result. It checks ordering and rejects duplicate IDs or exposed readings. The
verification mode makes one pass without recording durations.

The local development run passed 197 .NET tests, 233 client tests, four routine
integration workflows and the five untimed catalog queries. Three browser checks
passed for keyboard navigation, reader access and mobile layout. The backup
worker regression and the two-instance restore rehearsal also passed. All
fixtures were synthetic.

## Deferred catalog experiment

Only run `node tests/catalog-capacity.mjs --measure` when performance testing
is requested. Use a clean checkout after the Debug build above, on an otherwise
idle host. Record machine and Docker settings alongside the output. The script
performs the verification pass, then rotates the five queries through 40 rounds
for one signed-in reader. It reports the commit, build version, nearest-rank
median and p95 from request start through body receipt, and maximum decoded body
size per query. Token acquisition, setup, JSON validation and browser rendering
are outside those timings.

Compare repeated runs of the same scenarios and configuration. This fixture uses
one page with identical selection metadata. It cannot establish behavior for
varied filters, many dashboards or concurrent readers. Before increasing the
limit, repeat with representative metadata and the proposed size in isolation,
review query work and memory, and rerun the existing dashboard regression
comparison separately. No catalog timings were collected for this review.
