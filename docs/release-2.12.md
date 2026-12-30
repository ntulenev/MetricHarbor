# MetricHarbor 2.12.0-rc.1

This candidate extends the 2.11 reporting and reader workflows. The
[analytics guide](analytics.md) describes the calculations, controls and limits.

| Phase | Changes | Review scenario |
| --- | --- | --- |
| 1 | Distinct counts, percentiles, weights, conditional calculations and group shares | Compare a metric preview, a published widget and a query after a correction. |
| 2 | Calendar comparisons, daily trends, business days, moving averages and running totals | Check leap days, partial periods and a group with missing observations. |
| 3 | Point filtering, shared highlights, full screen, filter history and links | Inspect a point, filter a linked chart, undo and open a shared view as another authorized account. |
| 4 | Draft history, duplication, presets, alignment, live preview, filter coverage and device widths | Copy a section with a record table, undo the edit and review phone layout. |
| 5 | Reading dependencies, freshness, completeness, missing periods, outliers and empty states | Compare missing values, zeros and late deliveries. Review anonymous visibility. |

## Upgrading and recovery

Back up the project and database before upgrading. Keep the matching application
image and deployment values. Update the server and portal together. The new
metric definitions and dashboard fields use the existing versioned JSON storage.
Existing designs use the previous behavior when optional settings are absent.
Review [OpenAPI](openapi.json) and the [MCP tools](mcp.json) before generating
clients. Older readers cannot interpret new aggregations reliably. After saving
new definitions, use a matching pre-upgrade backup for a rollback. Rehearse
restoration in an isolated environment before production use.

## Verification scope

Run `npm run typecheck` and `npm test` locally using disposable databases.
The latter includes .NET and browser-independent client tests and the demo,
quality and proposal regressions. Use synthetic data for all automated checks.
Performance, real-site acceptance, visual review and upgrade recovery drills
remain separate release checks. No capacity claims are made for this candidate.
