# MetricHarbor 1.0 release notes

## Upgrading from 0.2

1. Back up the database, deployment values and data protection keys. Drain writes. The supported predecessor ledgers are 005 and 006. Run the new migration job before enabling web traffic. The migration is transactional and serialized. The host requires exactly the continuous ledger through 007.
2. Review membership. Portal administrators use explicit administrator handover. They need a local role for routine project operations. A project administrator can enable anonymous viewing when the installation permits it. The Helm chart starts with sharing disabled. Existing shared addresses survive migration until revoked. Disabling or archiving permanently retires the address. Re-enabling creates a new public URL.
3. Review clients. Published definitions omit the ingestion schema for viewer roles. Scoped service users see only dashboards whose sources all belong to their grant. Supply the project audience revision when publishing shared dashboards. See the [API guide](api.md) for updated preconditions and numeric bounds. Review input sources for values outside those bounds before cutover.
4. Sign in again after rollout. Verify the tag, readiness, identity metadata, current viewer links, integrations and expected totals. Follow [recovery procedures](deployment.md#recovery-and-rollback) before switching to an older binary.

## Capacity evidence

These results apply to the synthetic environment described here. One .NET 10 host on Windows, SDK 10.0.404, one PostgreSQL 17.12 Linux container on Docker Desktop with 12 logical CPUs and about 19.4 GiB available to Docker. The host used an i7-1255U, Docker's virtual disk, loopback networking, default Npgsql pooling and Chromium 161.0.8219.4. The p95 of 20 local health requests was 8 ms. Build and cluster work shared the machine during some runs. The seed used v1.0.0-alpha.5. The timing artifact was v1.0.0-alpha.7 on schema 007. The PostgreSQL image ID was `sha256:69bacad2d537e24ac7f3e54cf875c3f0c2e8a985a40db3f63d27ab777748cd67`.

The [load runner](../build/capacity.mjs) provisioned ten independent projects, 150 datasets and 150 published dashboards through the API. From 2026-01-01 to 2029-01-01 exclusive each dataset received 20 daily rows. The initial 3,300 batches loaded 3,288,000 rows in 297.6 seconds, averaging 11,049 rows/s. Import p95 was 1959 ms. Replaying all IDs took 36.6 seconds. The system retained exactly 3,300 receipts and 34,524,000 events. There were no failed seed or replay batches.

Each condition below ran three repetitions of 100 complete page opens. Ten concurrent clients each requested an eight-widget publication. One per wave rendered the actual UI. Each row includes 300 page samples and a subset of 30 browser completions. No page failed. Durations are milliseconds. Bytes are mean JSON payload for eight widget results before transport compression. The disabled-cache run bypasses the application cache but leaves PostgreSQL and OS caches intact. Disk-cold restart latency remains unmeasured.

| Cache | Range | Imports | p50 | p95 | p99 | Browser p95 | Import p95 | Bytes |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Disabled | 90 days | No | 513 | 1032 | 1387 | 1499 | — | 32205 |
| Disabled | 90 days | Yes | 368 | 1073 | 1163 | 1397 | 446 | 32205 |
| Disabled | 3 years | No | 1424 | 1859 | 2027 | 2108 | — | 14706 |
| Disabled | 3 years | Yes | 1788 | 2218 | 2379 | 2453 | 1581 | 14706 |
| Enabled | 90 days | No | 398 | 1099 | 1243 | 1291 | — | 32205 |
| Enabled | 90 days | Yes | 350 | 1006 | 1229 | 1306 | 434 | 32205 |
| Enabled | 3 years | No | 226 | 627 | 738 | 808 | — | 14706 |
| Enabled | 3 years | Yes | 261 | 832 | 1246 | 1282 | 508 | 14706 |

All page and browser p95 results met the reference limits of 2 seconds for 90 days and 5 seconds for 36 months. Each UI page requests a publication and eight widget results, plus navigation and definition reads. A representative three-year EXPLAIN ANALYZE used a bitmap heap scan over 21,920 records and a hash aggregate into 36 months. The unfiltered point cache reduced three-year p95 under imports from 2218 to 832 ms. No consistent short-window speedup is assumed.

## Storage, correction and recovery

The initial database used 1,574,753,971 bytes. The observation heap used 816,373,760 bytes, its indexes 743,432,192 and other relation storage 253,952. That is about 474 bytes per row including indexes. These figures are included in database size. The observed WAL directory reached 1 GiB. Temporary writes after restore totaled 402.3 MiB. These are sampled values. Provision at least 20 GiB as a starting budget for this profile, monitor growth and keep backups on independent storage. Index rebuilds during logical restore change physical size, so compare logical inventory and totals.

An off-volume dump took 12.2 seconds. A new database restored in 66.3 seconds including transfer from the host. The restore matched all 3,288,000 observations, the total, dashboard pointers, schema versions, 20 memberships, 4,070 audit entries and 3,300 receipts. The test corrected a historical day from 210 to 212, verified unchanged neighbors and a second project, then restored 210. The browser, REST and Client MCP were checked. A backfill before the three-year horizon remained present. The final count was 3,288,001 with 34,524,001 events. A separate [isolation drill](../tests/recovery.mjs) compared complete synthetic records including active grants and retired access before reopening the host.

The backup had no concurrent writes at cutoff. No committed rows were lost in this run. Database restore duration excludes incident response, DNS, operator approval and restoration of external systems. Operators must validate their own recovery objectives. Higher-frequency and multi-replica configurations are outside this measured profile.
