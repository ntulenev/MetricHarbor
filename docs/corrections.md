# MetricHarbor 1.1 release notes

## 1.1.1 · Portable merge cleanup

Use `v1.1.1` for the 1.1 release. The [v1.1.0 workflow](https://github.com/ntulenev/MetricHarbor/actions/runs/52183059550) failed in the new post-merge cleanup test on Linux. A wildcard expanded in the parent checkout before Git could stage the disposable fixture. The test now names the two copied scripts and checks staging explicitly. The merge test passed on Windows and in a Linux SDK container. The patch also updates the version, chart and gallery. Application behavior, API and schema 009 are unchanged.

The v1.1.1 Windows publish used for the 25 screenshot checks had assembly SHA-256 `893499793AE47A7413432F4AE6D1B018D2080BEA2FFC5A7C4238C66450E71F3D`. The corresponding local container image ID was `sha256:b65872a9090678444635840d0ecd4828ac60074611508f9678f98b73a0dcf1f9`. The gallery run again confirmed a total of 25 over REST and MCP.

The measurements below belong to v1.1.0. Use the [verification instructions](implementation.md) to reproduce them on your installation.

## Upgrading from 1.0

Back up the database, deployment values and data protection keys before applying schema 009. Test an isolated restore first. Follow the [deployment and rollback instructions](deployment.md). An old binary needs its matching schema. Keep the existing deployment offline until the new ledger, sign-in and reference values have been checked. The portal runs with a single replica and requires sign-in after a restart.

| Area | What changed | What to check after upgrading |
| --- | --- | --- |
| Access | Project administrators see members and can look up a registered account by exact ID. The installation directory remains with the portal owner. Archived projects are read-only. | Confirm roles and audit history. Test public access only on an explicitly shared project. |
| Reporting | An exact decimal string accompanies the original numeric value. Null dimensions are distinct from empty text. Results explain page and widget filters and empty intersections. | Use `exactValue` for precise read-back. Recheck reports that previously combined nulls with blanks. |
| Delivery | Equivalent UTC instants and numeric choices are recognized. Replays with changed contents are rejected. Manual corrections preserve delivery age. | Existing delivery timestamps retain their old meaning until the next import. |
| Publishing | The portal checks each default widget calculation before replacing the published revision. A newer publication triggers a coherent reload. | Later changes in data or filters can still result in a widget error. Review the default period and sample other ranges. |
| Designer | Direct links preserve the page. Section controls, draft navigation and delayed preview handling have changed. Four chart groups can be compared at a time. | Use the group controls to see additional series. Open the values table for exact figures. |

Consult the [API guide](api.md), [OpenAPI document](openapi.json) and [MCP tools](mcp.json). The v1 paths, tool names, IDs and numeric value remain available. The [1.0 results](release.md) describe the earlier build.

## Verification

The [release candidate workflow](https://github.com/ntulenev/MetricHarbor/actions/runs/52180852972) passed on Windows and Linux, including the analyzer controls. All three clean Linux cycles produced 1,754 files under src with totals of 132,046,499, 132,046,569 and 132,046,502 bytes. Each cycle exercised a separate copy of the published application. The stable version updates the assembly and Helm versions, documentation and screenshots. Post-merge cleanup has its own disposable Git test. See the [verification commands](implementation.md).

The stable local suite passed 28 .NET tests, 11 client tests and five Chromium scenarios. Database and API tests covered role boundaries, replay, rollback, recovery and contract discovery. Upgrades used populated ledgers 005 through 008. A separate restore checked inventory, access quarantine and reference values on 009. The access example returned the reference total of 25 over both REST and MCP. The [gallery](../README.md#portal-screenshots) includes 25 synthetic captures.

The Windows Release assembly used for the capacity runs had SHA-256 `59721FDB200EDC47305D8CBFAFCBF523C02E234797B89FF11CE32ADFDA212589`. Compare artifacts within the same build environment. The local Docker image ID and the registry manifest digest have different meanings.

## Deployment rehearsal

The [cluster test](../build/cluster.mjs) passed on Kubernetes 1.34.0 in kind with Helm 3.18.6. The local v1.1.0 image ID was `sha256:6a14fbab668105269c813492b9c7e76c7c51d8d0220a3b20e585cb9521cb0175`. It installed an empty database, checked the runtime privileges, exercised Production mode sign-in with a synthetic HTTPS issuer and verified MCP discovery. Key files survived the settings upgrade and the old session expired. The upgrade through fresh sign-in took 13.0 seconds. A settings rollback on schema 009 through fresh sign-in took 7.9 seconds. Both include reconnecting the loopback tunnel.

## Capacity and limits

The [results](capacity-1.1.0.json) use a single Windows host, PostgreSQL 17.12 in Docker Desktop and Chromium on the same laptop. The [reproduction guide](operations.md#reproducing-the-capacity-check) covers both profiles. The stable build seeded 3,288,000 observations in 3,300 batches across 10 projects and 150 datasets. It processed 17,111 rows per second during import and 142,251 on replay. Other local verification ran during seeding. A restored copy retained 34,524,000 events. The reference day changed from 210 to 212 and back to 210, then a backfill added one observation and one event.

All figures in the table are p95 milliseconds. Each condition in the mixed run has 300 measured page opens, including 30 Chromium renders. The ten-browser smoke run used one wave of ten independent Chromium contexts per condition. With ten samples the nearest-rank p95 is the slowest sample. PostgreSQL and operating-system caches remained available. The first page after each process restart was recorded independently.

| Series cache | Window | Imports | Mixed clients | Browser in mixed run | Ten browsers |
| --- | --- | --- | ---: | ---: | ---: |
| Off | 90 days | No | 651 | 752 | 2093 |
| Off | 90 days | Yes | 672 | 856 | 2187 |
| Off | 3 years | No | 2023 | 2118 | 3954 |
| Off | 3 years | Yes | 2374 | 3203 | 3950 |
| On | 90 days | No | 458 | 633 | 2355 |
| On | 90 days | Yes | 422 | 472 | 2064 |
| On | 3 years | No | 509 | 623 | 2076 |
| On | 3 years | Yes | 412 | 471 | 2392 |

**Mixed clients passed.** The 2,400 timed opens produced zero request or value errors. Both p95 measures stayed within 2,000 ms for 90 days and 5,000 ms for three years.

**Ten browsers missed the 90-day target.** The 80 pages produced the expected values. All four 90-day conditions exceeded 2,000 ms. The smoke run failed its latency assertion. Repeat with an independent load generator and the intended server resource limits before sizing a deployment. The mixed-client results do not establish support for ten simultaneous browser renders. Storage snapshots do not establish peak disk requirements.

## Installation acceptance

Use the [installation checks](deployment.md) for the actual certificate, issuer, ingress and grants. Rehearse a separate restore with independent backups, configuration, roles and keys. Measure the recovery time and lost writes. Demonstrate monitoring and alert delivery with the intended receiver. These checks remain specific to each deployment. The [roadmap](roadmap-2.0.md) covers project-level backup, migration and restoration.
