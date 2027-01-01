# MetricHarbor 3.2.0-rc.1

This candidate adds a [project report library](report-editions.md#find-a-report)
and a [change summary](report-editions.md#read-the-change-summary). The portal
footer, application and Helm chart identify the same release candidate.

## Five phases

| Phase | Result | Regression coverage |
| --- | --- | --- |
| 1. Catalog | Project membership, current page visibility, status and retention apply before search, counts and filter options. | [Authorization and lifecycle](../tests/reports.mjs) |
| 2. Library | Find reports across pages, share a signed-in address and return to the same search and scroll position. | [Eight-page reader workflow](../tests/e2e/report-library.spec.js) |
| 3. Baselines | Suggest a complete adjacent period. Resolve ambiguity manually and verify the full calculation before comparing. | [Leap months, filters, corrections and fixed dates](../tests/client/edition-compare.test.js) |
| 4. Summary | Track exact differences, target crossings and missing observations in report order. Select a change to focus its source row. | [Row navigation](../tests/e2e/report-charts.spec.js) and [printing](../tests/e2e/report-print.spec.js) |
| 5. Release checks | Verify access, older captures, responsive layout, exports and recovery from expired links. | [Mobile correction flow](../tests/e2e/report-editions.spec.js) and [synthetic screenshots](../README.md#portal-screenshots) |

## Contract and compatibility

The new member endpoint is `GET /api/v1/projects/{projectId}/editions/catalog`.
The [OpenAPI document](openapi.json) describes the summary response. The query accepts
`q`, `dashboard`, `page`, `view`, `from`, `to`, `status`, `incomplete`,
`correction`, `order`, `cursor` and `limit`. Specify the dashboard when selecting
a page. Dates use inclusive start and exclusive end. The query matches overlapping
periods. Order choices are `newest`, `oldest` and `period`. Follow `nextCursor`
while present. The library requests 20 summaries at a time. Full readings use
the existing edition endpoint. The 200-edition project limit bounds the server's
metadata filtering and sorting. No new copies of captured readings are stored.

Catalog paging currently bounds the response. PostgreSQL still projects metadata
from the authorized JSON documents before the application filters and sorts them.
The cost of reading compressed documents near the retention limit remains unmeasured.
Before raising that limit, compare query plans and I/O for a full inventory and a
narrow search. Consider indexed metadata columns and database paging if needed.
Keep visibility, option lists and counts on the same authorized snapshot.

Member links use `/{project}/overview/reports/{editionId}` so an existing
dashboard named Reports keeps its address. Existing history, review schedules,
notifications, approvals and CSV formats remain available. Summary counts
include unchanged rows. Unpaired positions have no delta.

## Upgrade and verification

Schema 030 is unchanged from 3.1.0. No report conversion or backfill is required.
Follow the [installation backup and rollback procedure](release-3.0.md#upgrade-and-rollback).
A 3.1 host can read the stored editions. The catalog route and project library
require 3.2. The regression checks covered reopening persisted editions after
restart and reading older captures without dashboard names or chart metadata.
A separate populated upgrade and rollback rehearsal remains open.

Local checks passed for 187 .NET tests, 195 client tests, four integration
workflows and 12 Chromium report regressions. Type checking and solution
formatting also passed. All fixtures and screenshots use synthetic data.
The library regression uses eight pages and 24 editions, verifies a single
list request on entry, and checks keyboard focus, both themes, mobile layout,
deep links and expiry. A separate regression follows a change to row 105.

```powershell
npm run typecheck
npm test
npx playwright test report-library.spec.js report-editions.spec.js report-print.spec.js report-charts.spec.js
dotnet format src/MetricHarbor.slnx --no-restore --verify-no-changes
```

[Mobile report library](screenshots/report-library-mobile.png) ·
[Desktop search](screenshots/report-library.png) ·
[Target crossing](screenshots/report-summary.png)

Performance and deployment tests were outside this pass. The
[accepted local baseline](capacity-diagnostics.md#accepted-local-baseline) is unchanged.
Audit this candidate before stable promotion.
