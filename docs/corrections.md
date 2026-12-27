# MetricHarbor 1.1 release work

**Upgrade.** Take a verified backup before applying schema 009. See the [operator instructions](deployment.md) for the separate predecessor rollback and forward recovery paths. Old binaries must use their matching schema. The deployment remains single-replica and requires sign-in after restart. See [API compatibility](api.md) for the additive client changes. [1.0 verification](release.md) is historical evidence.

**Day-to-day changes.** Existing project members are visible to their project administrator. Add others by exact account ID. The designer supports section removal and reordering, preserves page links, protects dirty work during navigation and refuses a publication with a failing default calculation. Time series show at most four groups together with an explicit page selector. Full values remain accessible. Manual edits no longer reset the delivery age.


The 1.0 release remains reproducible. The corrective series keeps the v1 URLs, UUIDs, numeric point property and tool names. Consumers needing exact decimals should use the accompanying decimal text. Numeric choices and UTC batch identity use the parsed value. Preserve existing receipts and fail a replay with changed data. A null optional dimension means missing.

Project administrators should see members and look up a specific registered user by ID. The portal owner retains the installation directory. Archive mode is read-only. Publishing should protect the previous publication when the candidate's default calculation fails. Future data changes can still produce an individual widget error. Report delivery time separately from the time of manual edits.

## Verification order

1. R1 verifies directory visibility, administration and archive behavior.
2. R2 verifies precise reporting, validation, ingestion and publication.
3. R3 verifies discovery and consumer behavior across REST and MCP.
4. R4 verifies designer navigation, charts and delayed responses.
5. R5 verifies model and analyzer controls, including failing examples in disposable checkouts.
6. R6 verifies the performance runner and diagnostic signals.
7. R7 verifies recovery on supported ledgers and the installation checks.
8. R8 repeats the release suite against the candidate and checks the stable version.

Use synthetic data and throwaway databases. Installation acceptance requires the operator's issuer, ingress, monitoring and independent backups. Do not infer production readiness from a local run.
