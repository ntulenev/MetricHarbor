# MetricHarbor 2.12.1

The patch keeps empty months visible in monthly report charts, including the first
and last month of a range. A dash means no observations. A measured zero stays zero.
Quarterly charts preserve entirely missing quarters in the same way.

## 2.12.0

This stable release extends the 2.11 reporting and reader workflows. The
[analytics guide](analytics.md) describes the calculations, controls and limits.

| Phase | Changes | Review scenario |
| --- | --- | --- |
| 1 | Distinct counts, percentiles, weights, conditional calculations and group shares | Compare a metric preview, a published widget and a query after a correction. |
| 2 | Calendar comparisons, daily trends, business days, moving averages and running totals | Check leap days, partial periods and a group with missing observations. |
| 3 | Point filtering, shared highlights, full screen, filter history and links | Inspect a point, filter a linked chart, undo and open a shared view as another authorized account. |
| 4 | Draft history, duplication, presets, alignment, live preview, filter coverage and device widths | Copy a section with a record table, undo the edit and review phone layout. |
| 5 | Reading dependencies, freshness, completeness, missing periods, outliers and empty states | Compare missing values, zeros and late deliveries. Review anonymous visibility. |

## Corrections since RC.1

- A single-day comparison stays one day across short months and leap years.
  A full calendar month still compares with the entire reference month.
- Conditional sums and counts work in additive charts. Group shares can use
  100% stacked bars. The designer rejects time analysis on combined panels
  before saving the draft.
- Daily trends and outlier checks use the exact decimal reading, including
  differences smaller than the browser can represent as a floating point number.
- Shared selections survive same-tab sign-in when session storage is available.
  The portal rejects retired choices on closed filters and starts a fresh undo
  history when the reader switches pages.
- Moving or copying a widget uses the displayed destination. The designer
  blocks transfers to a full section before modifying either section.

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
remain separate checks. They were outside the verification scope for this
release. This release makes no new capacity claims.
