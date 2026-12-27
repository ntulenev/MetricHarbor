# MetricHarbor 1.0 release notes

## Upgrading from 0.2

1. Back up the database, deployment values and data protection keys. Drain writes. The supported predecessor ledgers are 005 and 006. Run the new migration job before enabling web traffic. The migration is transactional and serialized. The host requires exactly the continuous ledger through 007.
2. Review membership. Portal administrators use explicit administrator handover. They need a local role for routine project operations. A project administrator can enable anonymous viewing when the installation permits it. The Helm chart starts with sharing disabled. Existing shared addresses survive migration until revoked. Disabling or archiving permanently retires the address. Re-enabling creates a new public URL.
3. Review clients. Published definitions omit the ingestion schema for viewer roles. Scoped service users see only dashboards whose sources all belong to their grant. Supply the project audience revision when publishing shared dashboards. See the [API guide](api.md) for updated preconditions and numeric bounds. Review input sources for values outside those bounds before cutover.
4. Sign in again after rollout. Verify the tag, readiness, identity metadata, current viewer links, integrations and expected totals. Follow [recovery procedures](deployment.md#recovery-and-rollback) before switching to an older binary.

## Candidate verification

The [v1.0.0-rc.3 workflow](https://github.com/ntulenev/MetricHarbor/actions/runs/52172589174) passed on Windows and Linux, including CLI and Visual Studio analyzer checks. Three full cycles in a disposable checkout each produced 1,750 files under src. The respective sizes were 131,369,903, 131,369,849 and 131,369,808 bytes. All three cycles left the source tree clean. The final version changes only the version properties, documentation, measured results and screenshots from that candidate.

The published stable build passed 24 .NET tests, nine client tests, four Chromium scenarios and the [integration checks](implementation.md#acceptance-coverage). The [gallery](../README.md#portal-screenshots) uses 25 synthetic captures. The access example returned the same reference total of 25 over REST and MCP.

## Deployment verification

The [cluster check](../build/cluster.mjs) used Kubernetes 1.34.0 in kind, Helm 3.18.6 and the local v1.0.0 image with Docker image ID `sha256:78cd3840427e5f65bb2486a71ecdbf2d3b3696f15ff6a783397671ba2d5a4bca`. Use the registry manifest digest from your own image promotion for the Helm pin. The check installed an empty database, verified runtime privileges and readiness, signed in over HTTPS in Production mode and checked the advertised MCP issuer and resource. It verified that the key files persisted and that a session expired after the upgrade.

A Helm settings upgrade through fresh sign-in took 12.4 seconds. Rolling back the settings on schema 007 through fresh sign-in took 9.9 seconds. Both timings include reconnecting the test tunnel. Separate integration checks exercised migrations from 005 and 006 and an isolated restore with active grants and sharing. No downgrade from 007 was attempted. The cluster used a synthetic HTTPS identity provider, test certificates and loopback port forwarding. Verify public TLS, ingress, issuer configuration, backups and alerts at the installation before accepting traffic.

## Capacity evidence

The synthetic environment used a single .NET 10 host on Windows, SDK 10.0.404 and one PostgreSQL 17.12 Linux container on Docker Desktop. Docker had 12 logical CPUs and about 19.4 GiB available. The host used an i7-1255U, Docker's virtual disk, loopback networking, default Npgsql pooling and Chromium 161.0.8219.4. The p95 of 20 local health requests was 19 ms. The seed used v1.0.0-alpha.5. The timing run used the published v1.0.0 host on schema 007, with local builds and other test runs stopped. The PostgreSQL image ID was `sha256:69bacad2d537e24ac7f3e54cf875c3f0c2e8a985a40db3f63d27ab777748cd67`.

The [load runner](../build/capacity.mjs) provisioned ten independent projects, 150 datasets and 150 published dashboards through the API. From 2026-01-01 to 2029-01-01 exclusive each dataset received 20 daily rows. The initial 3,300 batches loaded 3,288,000 rows in 297.6 seconds, averaging 11,049 rows/s. Import p95 was 1959 ms. Replaying all IDs took 36.6 seconds. The system retained exactly 3,300 receipts and 34,524,000 events. There were no failed seed or replay batches.

Each condition below ran three repetitions of 100 complete page opens. Ten concurrent clients each requested an eight-widget publication. One per wave rendered the actual UI. Each row includes 300 page samples and a subset of 30 browser completions. No page failed. Durations are milliseconds. Bytes are mean JSON payload for eight widget results before transport compression. The disabled-cache run bypasses the application cache but leaves PostgreSQL and OS caches intact. Disk-cold restart latency remains unmeasured.

| Cache | Range | Imports | p50 | p95 | p99 | Browser p95 | Import p95 | Bytes |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Disabled | 90 days | No | 414 | 901 | 1195 | 1253 | — | 32205 |
| Disabled | 90 days | Yes | 476 | 795 | 995 | 1108 | 442 | 32205 |
| Disabled | 3 years | No | 1531 | 2012 | 2363 | 2222 | — | 14706 |
| Disabled | 3 years | Yes | 1540 | 2060 | 2253 | 2347 | 1376 | 14706 |
| Enabled | 90 days | No | 293 | 604 | 834 | 852 | — | 32205 |
| Enabled | 90 days | Yes | 220 | 529 | 593 | 678 | 620 | 32205 |
| Enabled | 3 years | No | 205 | 478 | 595 | 632 | — | 14706 |
| Enabled | 3 years | Yes | 301 | 639 | 769 | 815 | 297 | 14706 |

In this run all page and browser p95 results met the reference limits of 2 seconds for 90 days and 5 seconds for 36 months. Each UI page requests a publication and eight widget results, plus navigation. Filtered dashboards also load the metric catalog for field names. A representative three-year EXPLAIN ANALYZE used a bitmap heap scan over 21,920 records and a hash aggregate into 36 months. The unfiltered point cache reduced three-year p95 under imports from 2060 to 639 ms. No consistent short-window speedup is assumed.

A previous shared-machine run completed all 2,400 opens without errors. In that run the warm 90-day case without imports recorded 1,440 ms combined p95 and 2,612 ms browser p95. The browser exceeded the two-second target. On that run the first 30 seconds with caching enabled showed a maximum one-second p95 of 640 ms for connection acquisition and 163.5 ms for the coordination lock. Avoid running builds alongside capacity checks. Monitor the browser subset separately because the API-only requests can hide slow rendering. The runner now enforces both p95 thresholds.

In the next run, with local builds stopped, the uncached 90-day case during imports took 2,348 ms at browser p95. Direct navigation now reads only the selected snapshot, skips unused metadata and defers chart tables until opened. Under the same workload the final browser p95 was 1,108 ms. Shared hardware and run-to-run variation limit causal comparisons.

The [machine-readable results](capacity-1.0.0.json) include the per-condition distributions, prior measurements, storage samples, query plan summary and process counters. During the first 30 seconds of each cache mode, the application averaged 1.25 CPU seconds per second with caching disabled and 1.20 enabled. Peak sampled working sets were 194 and 192 MiB. The median of one-second p95 samples for connection acquisition was below 0.05 ms in both modes. The corresponding lock values were 33.4 and 26.3 ms, and database command values were 78.8 and 44.5 ms. The longest interval p95 for connection acquisition reached 502 ms. Check for pool pressure when scaling beyond this profile.

## Storage, correction and recovery

The initial database used 1,574,753,971 bytes. The observation heap used 816,373,760 bytes, its indexes 743,432,192 and other relation storage 253,952. That is about 474 bytes per row including indexes. These figures are included in database size. The observed WAL directory reached 1 GiB. Temporary writes after restore totaled 402.3 MiB. These are sampled values. Provision at least 20 GiB as a starting budget for this profile, monitor growth and keep backups on independent storage. Index rebuilds during logical restore change physical size, so compare logical inventory and totals.

An off-volume dump took 12.2 seconds. A new database restored in 59.5 seconds including transfer from the host. The restore matched all 3,288,000 observations, the total, dashboard pointers, schema versions, 20 memberships, 4,070 audit entries and 3,300 receipts. The test corrected a historical day from 210 to 212, verified unchanged neighbors and a second project, then restored 210. The browser, REST and Client MCP were checked. A backfill before the three-year horizon remained present. Between the correction check and the last timing sample, observations including indexes went from 1,294,721,024 to 1,294,876,672 bytes. The final count was 3,288,001 with 34,524,001 events. A separate [isolation drill](../tests/recovery.mjs) compared complete synthetic records including active grants and retired access before reopening the host.

The backup had no concurrent writes at cutoff. No committed rows were lost in this run. Database restore duration excludes incident response, DNS, operator approval and restoration of external systems. Operators must validate their own recovery objectives. Higher-frequency and multi-replica configurations are outside this measured profile.
