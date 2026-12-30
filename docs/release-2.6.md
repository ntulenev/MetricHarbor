# MetricHarbor 2.6.0-rc.1

Editors can reuse a published dashboard in an existing project. They choose
local metrics, check real destination readings and create a draft. Publishing
remains a separate decision. See the [walkthrough](templates.md) for the UI
and [REST steps](templates.md#rest-workflow).

![Reviewing a release dashboard with destination data](screenshots/template-review-night.png)

## Changes for readers and authors

- **Metric discovery** searches by name, code, category and owner. Expand a
  result to inspect its calculation grain, dimensions, delivery time and
  affected publications. Versions and links follow the caller's permissions.
  Anonymous search excludes owners.
- **Dashboard templates** carry a published layout and its requirements.
  Each pin needs an explicit destination version. The mapping checks units,
  aggregation, grain, dimension types and target availability. Users supply
  new fixed filter values and choose local destinations for external links.
- **Review and creation** show local readings, mapped fields and the eventual
  audience. Cancel exits without saving. Creation assigns new IDs and writes
  the draft, pins and audit event in one transaction. Reusing the same export
  in this project opens the existing dashboard and preserves its edits.

The [REST schema](openapi.json) adds discovery, export, preview and apply.
The [MCP tools](mcp.json), role model and PostgreSQL schema 020 remain in
place. The portal accepts templates up to 2 MiB. A review has a combined
limit of 100,000 points. Ordinary titles and displayed targets travel with
the file. Inspect them before sharing it.

## Upgrade and rollback

1. Preserve matching binaries, database backup, package storage and keys.
   Test a restore in isolation. For earlier database versions review the
   [summary migration](release-2.3.md#before-upgrading).
2. Pause writes, run the migrator and deploy the worker, server and portal
   assets together. Check the version in the portal and at `/version`.
   Existing dashboards keep their version pins. Category is optional.
3. Check one existing total, a published detail link and a restricted read.
   Use disposable projects to test export, cancel, creation and publication.
   Verify the intended audience before enabling any anonymous access.
4. For binary rollback, stop writes and restore the pre-upgrade snapshot
   with its matching storage, keys and binaries. Validate known readings
   before resuming imports. Older binaries may drop the new category and
   template identity on a subsequent save.

## Local verification

The [synthetic workflow](../tests/e2e/templates.spec.js) rejected orders as
a substitute for releases despite their matching code. The preview and
publication both returned 171 for the destination's East squad. Opening
its breakdown showed two components. The checks include restricted
service discovery, viewer refusal, stale revisions, changed audiences,
internal and external links and cancelling before creation. Injecting a
database failure left the dashboard, revision and pin counts unchanged.
Two simultaneous requests for one file returned the same dashboard ID.

All 44 gallery views passed layout checks in both themes from 360 through
1,680 pixels. Manual review caught narrow columns splitting the metric
name and category. They now stack in one cell. The [mobile regression
check](../tests/e2e/discovery.spec.js) verifies the available width and
the single-line name in the demo.

The [query diagnostic](../tests/query-cost.mjs) with 121 versions and 50
revoked grants measured p95 values of 39.66 ms for an editor, 57.09 ms for a
service and 26.26 ms for a pinned read. A build ran concurrently. These
figures describe the local diagnostic and have no browser latency budget.

The command-line and Visual Studio analyzer checks passed. The package
reader handled the v1.3.0 fixture. Upgrade and rollback rehearsals passed
from v2.0.0, v2.1.0, v2.2.0, v2.3.0-rc.6, v2.4.0-rc.1 and v2.5.0-rc.1.

The portal and identity fixture images built locally. Helm lint and
rendering passed. A disposable Kubernetes installation verified HTTPS
sign-in, upgrade and rollback. Including a fresh sign-in, upgrade took
13.2 seconds and rollback took 7.9 seconds. The local portal image ID was
`sha256:c75e99db5d0064ee90dda7e0b77499af9bd3619d712173fba019efaa7cf711cf`.

## Repeated verification

All three clean checkout cycles at `170eda5` passed. Each ran 83 .NET tests,
69 client tests, 24 browser scenarios and nine additional scenarios against
a staged publish directory. Checks also covered types, formatting, REST
and MCP contracts, migrations from schemas 005 through 019, recovery and
cleanup. The three [76-file manifests](builds-2.6.0-rc.1.json) match after
normalizing generated HTTP Last-Modified timestamps. The formatter reported
duplicate analyzer release-note entries while loading the workspace. All
format checks passed and all three clean builds had zero warnings and errors.

After the full run, the default local command changed to `npm test`.
It passed in 70 seconds on this machine with the 83 .NET tests, 69
client tests and disposable SQL, REST, MCP and read-only regression checks.
The application code stayed unchanged. The measurements below come from
the earlier run. Future performance checks require an explicit request.

The [verification guide](implementation.md) lists repeatable commands.
Hosted workflows remain disabled. The [installation checklist](deployment.md)
still requires independent testing of ingress, identity, storage, backup
custody and recovery objectives.

## Capacity results

**The local latency gate remains open.** All 2,620 dashboard opens returned
the expected data. Of 28 conditions, 25 met both p95 targets and three
missed the chart target. Every condition had complete coverage. Across
individual opens, 26 data responses and 68 chart renders were late.
These counts overlap.

The [usage matrix](capacity-diagnostics.md#local-usage-matrix) used 3,288,000
synthetic observations in ten projects over three years. Each cell gives
**data / visible charts** in milliseconds at p95. The targets are 2,000 ms
for three months and 5,000 ms for a two-year request. Staggered starts span
five seconds. The browser, portal and database shared a development machine.

| Readers and work | Cached | Cache bypassed |
| --- | ---: | ---: |
| 10 together, quarter | 628 / 744 | 730 / 808 |
| 1 alone, two years | 82 / 113 | 104 / 134 |
| 25 together, reads only | 1,829 / 1,913 | 1,586 / 1,707 |
| 25 together, imports | 1,972 / 2,069 | 1,884 / 1,958 |
| 25 together, backup | 1,913 / 1,981 | 1,763 / 1,839 |
| 25 together, both | 1,738 / 1,823 | 1,945 / 2,072 |
| 25 together, both on one project | 1,604 / 1,789 | 1,918 / 2,053 |
| 25 staggered, reads only | 99 / 129 | 154 / 197 |
| 25 staggered, imports | 106 / 148 | 121 / 156 |
| 25 staggered, backup | 171 / 258 | 277 / 366 |
| 25 staggered, both | 207 / 305 | 217 / 296 |
| 25 staggered, both on one project | 269 / 335 | 192 / 260 |
| Mixed wave, 24 quarter readers | 1,800 / 1,950 | 1,809 / 1,946 |
| Same mixed wave, 1 historical reader | 1,666 / 1,826 | 1,873 / 1,956 |

All staggered conditions, two-year reads and mixed waves met both targets.
The misses occurred with 25 simultaneous three-month readers. Imports
with caching reached 2,069 ms for charts. With caching bypassed, imports
plus backup reached 2,072 ms across projects and 2,053 ms on one project.
The [2.5 run](release-2.5.md#capacity-results) passed 22 of 28 conditions.
The shared host limits comparisons between runs.

The run replayed all 174 writes, missed no scheduled starts and completed
12 backups. The private restore contained 328,800 rows with the expected
sum of 2,945,390,400. It excluded the marker and all 19 batches after the
cutoff. Verification took 54.8 seconds and the restore drill measured
53.7 seconds to a usable copy.

In the separate grouped chart test, ten simultaneous readers reached
902 / 993 ms at p95. All 60 opens met the two-second budget. At 25 readers,
p95 was 2,240 / 2,332 ms with 59 of 150 opens over budget. Both reader
counts verified the high-cardinality diagnostic and recovery.

The [measurements](capacity-2.6.0-rc.1.json) cover the standard eight-widget
workload and the grouped chart diagnostic. Discovery and template review
have no separate load measurement. Timing misses, independent browser
testing and site acceptance remain open before stable promotion.
