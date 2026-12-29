# MetricHarbor 2.4.0-rc.1

This candidate adds [goals and comparisons](goals.md) to existing projects.
A dashboard can show what changed, whether a goal was met and how a rate was
calculated. Schema 020 and the existing permission model remain in use.

![A weekly dashboard with three KPI cards, one line chart and one bar chart](screenshots/delivery-targets.png)

[Dark theme](screenshots/delivery-targets-night.png) · [Phone layout](screenshots/delivery-targets-mobile.png)

## What changed

- **Metric goals.** Editors can attach one inclusive lower or upper threshold
  to a revision. The designer lets them show it independently on each widget.
  A new definition leaves existing publications pinned to their original versions.
- **Previous periods.** A KPI can request its prior reading, signed change and
  relative change. A change between percentages uses percentage points. The
  portal resolves both local date ranges in the same authorized database snapshot.
  It never invents a baseline when data is missing.
- **Ratio of sums.** A percentage combines two ordinary numeric fields from
  one dataset. The server sums matching complete pairs under the same filters,
  then divides. The preview, values table, CSV, REST and Client MCP expose
  the paired totals and number of exclusions.
- **Chart targets.** Line and bar charts include the bound in the scale, with a
  patterned rule and a separate label. The inspection panel and accessible
  values table provide the gap and status without relying on color.

See the [OpenAPI snapshot](openapi.json) and [Client MCP tools](mcp.json).
Existing grants and tools keep their scopes. The anonymous metric catalog
continues to omit internal attribution. Enable a target on a widget only if
its intended readers may see the threshold. Compare periods only where the
prior values can be shared with the same audience.

## Upgrade and rollback

1. Preserve the existing binaries, database, package store and keys. Restore a
   copy in isolation before upgrading. For a database older than 020, review
   the [daily summaries migration](release-2.3.md#before-upgrading).
2. Stop writes, run the matching migrator and deploy the portal, assets and worker
   together. An existing 020 database requires no new migration. The old metric
   and widget snapshots default to no goal or previous-period comparison.
3. Check the version label, a prior publication and a known reading. Try
   [a duration goal](goals.md#publish-a-shared-target) on a new revision. Preview
   before publishing. Retain the old revision for reversal. Verify one private
   backup restore before reopening writes.
4. To reverse a dashboard change on 2.4, restore the previous publication as
   a draft and explicitly publish it. For binary rollback, stop writes and
   restore the pre-upgrade data with its matching binaries and keys. Earlier
   clients cannot interpret a new rate definition. Reconcile later receipts
   before resuming imports. Do not edit the schema ledger.

## Local verification

The [synthetic dashboard](../build/goals-demo.mjs) returned 2,520 of 2,800
deliveries on time. That is 90% against 95%, down 3 percentage points from the
prior week. The second card met its four-hour limit at 3.7 hours. A full
backup restored the published KPI results, both target directions and paired
inputs to a project with new identifiers. A separate [rate test](../tests/rates.mjs)
exercised the 23-hour Oslo day, incomplete pairs, a zero denominator, a true
zero rate and corrections to both periods.

The gallery passed both themes at widths from 360 to 1,680 pixels. The
[chart checks](../tests/e2e/goal-charts.spec.js) exercised anonymous access,
grouped lines, category bars, keyboard inspection, mouse pinning, forced
colors and the signed values table. The query-cost diagnostic included 121
versions and 50 revoked grants. Its editor, service and pinned read p95 values
were 47.49, 68.95 and 20.89 ms on this local host.

Both Linux images built. Helm lint and template rendering passed. A disposable
Kubernetes 1.34 installation passed smoke, HTTPS sign-in and key persistence
checks. Upgrade through fresh sign-in took 16.0 seconds and rollback took
10.1 seconds. These local checks used port forwarding. Ingress, identity,
storage, backup custody and recovery objectives need separate
[installation acceptance](deployment.md).

## Repeated verification

All three clean cycles at `5c7bce0` passed. Each ran 77 .NET tests, 67 client
tests, 19 browser tests and 9 additional browser tests against the staged
package. They also ran format and type checks, exercised the database and
service contracts, upgraded from schemas 005 through 019 and verified
installation recovery. The [76-file publish manifests](builds-2.4.0-rc.1.json)
match after normalizing generated HTTP Last-Modified timestamps.
The formatter reported duplicate entries for the two analyzer release-note
files. The builds reported zero warnings and zero errors.

The .NET CLI and Visual Studio analyzer controls passed. Separate local
rehearsals verified the v1.3.0 configuration package and binary upgrade and
rollback from v2.0.0, v2.1.0, v2.2.0 and v2.3.0-rc.6. Hosted workflows remained
disabled. The [verification guide](implementation.md) lists the commands.

## Capacity results

**The local latency gate failed.** All 2,620 dashboard opens returned correct
readings. Sixteen of 28 conditions met both p95 targets and 12 missed. No
condition lacked coverage. Across individual opens 230 were late for data and
611 were late for visible charts. These counts overlap.

The [usage matrix](capacity-diagnostics.md#local-usage-matrix) used 3,288,000
observations over three years, ten projects and a maximum of 25 viewers.
The browser, portal and database shared a development machine. Each cell gives
**data / visible charts** in milliseconds at p95. The targets are 2,000 ms for
three months and 5,000 ms for two years. Staggered starts span five seconds.

| Readers and work | Cached | Cache bypassed |
| --- | ---: | ---: |
| 10 together, quarter | 918 / 1,022 | 982 / 1,053 |
| 1 alone, two years | 130 / 182 | 159 / 240 |
| 25 together, reads only | 2,159 / 2,386 | 1,926 / 2,096 |
| 25 together, imports | 2,021 / 2,122 | 2,226 / 2,329 |
| 25 together, backup | 2,416 / 2,566 | 2,249 / 2,314 |
| 25 together, both | 1,995 / 2,193 | 2,326 / 2,432 |
| 25 together, both on one project | 2,042 / 2,221 | 2,035 / 2,264 |
| 25 staggered, reads only | 129 / 166 | 127 / 165 |
| 25 staggered, imports | 136 / 182 | 117 / 153 |
| 25 staggered, backup | 286 / 388 | 297 / 391 |
| 25 staggered, both | 314 / 423 | 264 / 358 |
| 25 staggered, both on one project | 233 / 329 | 188 / 272 |
| Mixed wave, 24 quarter readers | 2,119 / 2,276 | 1,934 / 2,081 |
| Same mixed wave, 1 historical reader | 2,129 / 2,284 | 2,078 / 2,146 |

All staggered conditions and all two-year reads met their p95 targets.
The synchronized peak exceeded the quarter target with each background load.
The harness replayed 194 writes, missed no scheduled starts and completed 12
backups. The private restore recovered 328,800 rows with the expected sum of
2,945,390,400 and excluded all 20 batches after the snapshot cutoff.

In the separate grouped test, ten simultaneous viewers reached 840 / 955 ms
at p95 with all 60 opens within budget. At 25 viewers, p95 reached
2,328 / 2,438 ms and 27 of 150 opens exceeded two seconds. Both runs verified
the larger 106,313-point selection and its split into two smaller requests.

The [measurement record](capacity-2.4.0-rc.1.json) covers the standard synthetic
eight-widget workload. It does not establish a separate capacity limit for a
page of paired rates and comparisons. This candidate keeps the existing latency
budgets. Independent browser hardware, peak latency and site acceptance remain
open before stable promotion.
