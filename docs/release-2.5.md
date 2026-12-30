# MetricHarbor 2.5.0-rc.1

This candidate connects a published reading to its breakdown. The
[exploration guide](exploration.md) covers setup, keyboard and touch controls,
filter semantics and exports. The [2.4 guide](release-2.4.md) covers goals,
paired percentages and previous-period KPIs.

![The selected team's release counts by service](screenshots/service-ranking-night.png)

## Changes for readers and authors

- **Linked pages** let an editor assign a published destination on another page
  in this project. Calendar selections respect partial weeks and months.
  Compatible field IDs carry the group and filters. The portal requests the
  current destination publication and permissions, then restores the source
  selection on Back. A copied URL contains no selected values.
- **Filters** accept multiple exact values per field. Repeated query parameters
  preserve commas in individual values. The effective selection intersects
  local constraints. Readers can inspect fixed date exceptions and empty
  intersections. Anonymous users receive suggestions from visible groups.
- **Ranked tables** compare each current group with its previous total. Comparisons
  and current values come from the same authorized snapshot. Readers can sort
  exact values or changes in either direction and expand the original row limit.
  Highlighting supplements signed text. Exports retain all returned groups.

Schema 020, the existing roles and service grants remain in use. The
[OpenAPI schema](openapi.json) describes optional widget settings and the
[MCP snapshot](mcp.json) records the existing tool contracts. No new endpoint
or access token is required. Enabling a ranked table makes the prior readings
visible to its readers. Check the project's public audience before publishing.

## Upgrade and rollback

1. Preserve matching binaries, database backup, package storage and keys.
   Test a restore in isolation. If upgrading from before schema 020, first
   review the [summary migration](release-2.3.md#before-upgrading).
2. Pause writes. Run the release migrator and deploy the worker, server and
   portal assets together. Existing widgets have no links or rankings until
   an editor enables them. Confirm the candidate version in the portal.
3. Check one existing publication and an API read with a known total. Publish
   a test breakdown first and then a link to it. Verify the destination after
   changing the source interval, returning with Back and opening the address
   in a fresh session. Check anonymous access only on a disposable project.
4. To reverse a design change, restore the older publication as a draft and
   publish it explicitly. Before retiring a destination, remove incoming links.
   For binary rollback stop writes, restore the pre-upgrade snapshot with its
   matching keys and binaries and verify totals before resuming imports.
   Older binaries cannot preserve new settings when saving designs.

## Local verification

In the [synthetic workflow](../build/explore-demo.mjs), selecting Platform
for 28–29 February 2028 passes the final two days of the displayed week.
The source chart shows 18 releases. Search contributed 11, up from 6.
Gateway contributed 7, down from 9. The one-row table expands to both services.
The CSV also contains both groups and excludes the other team's service.
A separate anonymous test selects a partial week at the start of the period,
returns to the pinned reading, encounters a retired page and verifies revocation.

All 40 gallery captures passed layout checks in both themes from 360 through
1,680 pixels. The first gallery run found horizontal scrolling on a 360-pixel
screen. The final ranked table switches to labeled rows in narrow containers.
The browser suite checks the scroll width after expanding the group list.

Both CLI and Visual Studio builds passed the analyzer controls. The legacy
v1.3.0 configuration package and the upgrade and rollback rehearsals from
v2.0.0, v2.1.0, v2.2.0, v2.3.0-rc.6 and v2.4.0-rc.1 passed. The query-cost
diagnostic ran separately from the capacity matrix. Hosted workflows remained
disabled.

The Linux portal and identity fixture images built locally. Helm lint and
template rendering passed. A disposable Kubernetes installation verified
HTTPS sign-in and retained data protection keys. Upgrade through fresh sign-in
took 55.7 seconds and rollback through fresh sign-in took 47.7 seconds on
this shared host. The portal image digest was
`sha256:6af84f02a457b00893926feffcb3298fd73d34529edd723915499bfa6ebc5697`.

## Repeated verification

All three clean checkout cycles at `9016d87` passed. Each ran 81 .NET
tests, 68 client tests, 22 browser scenarios and nine additional scenarios
against a staged publish directory. Checks also covered format, types,
REST and MCP contracts, migrations from schemas 005 through 019, installation
recovery and cleanup. The three [76-file manifests](builds-2.5.0-rc.1.json)
match after normalization of generated HTTP Last-Modified timestamps.
The formatter reported workspace warnings for duplicate analyzer release-note
entries. The format checks passed and all three clean builds had zero warnings
and zero errors.

The [verification guide](implementation.md) lists repeatable commands.
The [installation checklist](deployment.md) still requires independent checks
of ingress, identity, storage, backup custody and recovery objectives.

## Capacity results

**The local latency gate failed.** All 2,620 opens reconciled. Twenty-two of
28 conditions met the p95 limits for both data and visible charts. Six missed
and none had incomplete coverage. Across individual opens 324 were late for
data and 560 for visible charts. These counts overlap.

The [usage matrix](capacity-diagnostics.md#local-usage-matrix) used 3,288,000
synthetic observations across ten projects over three years. Each cell gives
**data / visible charts** in milliseconds at p95. The targets are 2,000 ms
for three months and 5,000 ms for a two-year request. Staggered starts span
five seconds. The browser, portal and database shared a development machine.

| Readers and work | Cached | Cache bypassed |
| --- | ---: | ---: |
| 10 together, quarter | 881 / 1,023 | 892 / 1,016 |
| 1 alone, two years | 99 / 138 | 138 / 189 |
| 25 together, reads only | 1,746 / 1,846 | 2,087 / 2,234 |
| 25 together, imports | 1,667 / 1,799 | 1,987 / 2,170 |
| 25 together, backup | 1,662 / 1,757 | 2,561 / 2,691 |
| 25 together, both | 1,730 / 1,926 | 1,831 / 1,975 |
| 25 together, both on one project | 1,674 / 1,807 | 2,258 / 2,477 |
| 25 staggered, reads only | 124 / 162 | 127 / 174 |
| 25 staggered, imports | 133 / 187 | 125 / 160 |
| 25 staggered, backup | 256 / 356 | 240 / 331 |
| 25 staggered, both | 253 / 355 | 253 / 349 |
| 25 staggered, both on one project | 365 / 504 | 390 / 495 |
| Mixed wave, 24 quarter readers | 2,315 / 2,518 | 2,240 / 2,340 |
| Same mixed wave, 1 historical reader | 2,486 / 2,562 | 2,249 / 2,331 |

All staggered conditions met both targets. A single two-year reader stayed
within budget even when sharing the wave with 24 three-month readers. The
three-month readers in those mixed waves missed the target with both cache
settings. Four additional simultaneous quarter loads missed when bypassing
the cache. The [2.4 run](release-2.4.md#capacity-results) passed 16 of 28.
Run-to-run differences on this machine cannot establish a speedup.

The test replayed all 186 writes, missed no scheduled starts and completed
12 backups. The private restore contained 328,800 rows with the expected sum
of 2,945,390,400. It excluded the marker and all 21 batches after the cutoff.
Verification took 57.0 seconds and the restored copy was usable in 60.1 seconds.

In the separate grouped-chart test, ten simultaneous readers reached
1,025 / 1,149 ms at p95. All 60 opens met the two-second budget. At 25 readers,
p95 was 2,785 / 2,945 ms with 101 of 150 opens over budget. The prior candidate
reached 2,438 ms for visible charts at 25. Both reader counts verified the
106,313-point diagnostic and its split into two authorized reads.

The [measurement record](capacity-2.5.0-rc.1.json) covers the standard eight-widget
workload and the grouped chart diagnostic. A workload dominated by ranked
tables has no separate capacity measurement. The timing misses, independent
browser testing and site acceptance remain open before stable promotion.
