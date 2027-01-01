# MetricHarbor 3.2.0

This release adds a [project report library](report-editions.md#find-a-report)
and a [change summary](report-editions.md#read-the-change-summary). The portal
footer, application and Helm chart identify the same version. The
[Nerpa guide](nerpa.md) follows readers from a chart to its source metric and
explains saved reports and comparisons.

## 3.2.0 verification

The 3.2.0 build retains the RC.4 application behavior and schema 030.
Type checking, 189 .NET tests, 206 client tests and the four standard
integration workflows passed. The host assembly and Helm chart identify
3.2.0. Both guide images in the Debug publish output matched the source files.
The [next milestones](roadmap-4.0.md) are proposals for later releases.

The release candidate results below identify which build was exercised.
The routine checks do not measure performance or verify a site deployment.

## Five phases

| Phase | Result | Regression coverage |
| --- | --- | --- |
| 1. Catalog | Project membership, current page visibility, status and retention apply before search, counts and filter options. | [Authorization and lifecycle](../tests/reports.mjs) |
| 2. Library | Find reports across pages, share a signed-in address and return to the same search and scroll position. | [Eight-page reader workflow](../tests/e2e/report-library.spec.js) |
| 3. Baselines | Suggest a complete adjacent period. Resolve ambiguity manually and verify the full calculation before comparing. | [Leap months, filters, corrections and fixed dates](../tests/client/edition-compare.test.js) |
| 4. Summary | Track exact differences, target crossings and missing observations in report order. Select a change to focus its source row. | [Row navigation](../tests/e2e/report-charts.spec.js) and [printing](../tests/e2e/report-print.spec.js) |
| 5. Release checks | Verify access, older captures, responsive layout, exports and recovery from expired links. | [Mobile correction flow](../tests/e2e/report-editions.spec.js) and [synthetic screenshots](../README.md#portal-screenshots) |

## RC.4 guided help and documentation

Open **Guide** in the signed-in workspace to [meet Nerpa](nerpa.md). She follows
the current page, highlights controls and explains chart readings, metric
previews and report comparisons. The available topics follow the project
navigation. Help moves into supported dialogs and returns to the previous
tip when they close. Public dashboard links have no workspace guide.

The seven illustrations switch without motion when reduced motion is enabled.
Both image assets ship with the application. No external service, new setting,
database migration or change to the API is required.

The [README](../README.md) links to the [local setup](getting-started.md),
[access guide](access.md), [illustrated tour](portal-tour.md),
[release history](release-history.md) and [cleanup instructions](implementation.md#after-each-merge).

The RC.4 build passed type checking, 189 .NET tests, 206 client tests and
the four default integration workflows. A focused reader regression checked
the footer version, both illustrations, guide navigation, a calculation and
page width in the day and night themes. The PowerShell access example resolved
the demo project by code and returned 25 orders on disposable PostgreSQL.
The [dashboard screenshot](screenshots/nerpa-day.png) shows the RC.4 build.
Performance, upgrade and deployment rehearsals were outside this pass.

## RC.3 corrections

1. A successful capture reserves its ID for the lifetime of the project, even
   after expiry and purge. Reusing an expired ID returns 409. This uses the
   existing append-only capture audit in the project write transaction on schema
   030. Preserve audit history on restore. IDs whose history was manually removed
   cannot be recovered from an empty audit. Both exports verify the selected capture.
2. Empty readings and gaps carry no measured value. The comparison shortcut for
   corrections verifies the same calculations as the baseline picker. Historical
   values remain readable when the definitions are unavailable.
3. The catalog adds `inventory` and `useFullId`. A changed set of matches returns
   readers to the first page with filters intact. A failed detail read can retry
   the original link. Shared short references are disambiguated.
4. The summary, exact values and print follow grid order with the original tab
   sequence. Repeated titles gain context. Line and bar keys retain their neutral
   background in both themes. Mobile deltas stay with the status.
5. Candidate verification covers unit and regression checks only. The report
   regressions cover both themes, mobile navigation, exports and recovery.
   The earlier upgrade rehearsal and capacity baseline remain separate evidence.

The RC.3 unit and default regression run passed 189 .NET tests, 203 client tests
and four integration workflows. Additional access, data and workspace regression
scripts passed, as did type checking and solution formatting.
All 15 report browser regressions passed, including
same-revision export refusal, a changing inventory, retry and historical metadata.
The six-group synthetic line chart at 390 px had a minimum active key contrast of
4.20 to 1 in daylight and 7.55 to 1 at night. The regression checks line and bar
keys at 390, 768 and 1440 px. No performance or deployment checks were run for RC.3.

## RC.2 corrections

| Area | Reader experience | Verification |
| --- | --- | --- |
| Access and selection | A withdrawn edition disappears when history invalidates it. A newly published correction requires a choice. Incompatible selections leave the picker. | [Two-session report checks](../tests/e2e/report-consistency.spec.js) |
| Comparisons | An excluded working day or holiday has no counterpart. A missing measurement on a shared day remains a change. Print keeps every count separate. | [Calendar cases](../tests/client/edition-compare.test.js) and [print preview](../tests/e2e/report-print.spec.js) |
| Navigation and layout | Search by filter value, check the short edition reference and reopen page history after reload. The dashboard filter uses the newest visible name. Narrow cards follow the saved grid and keep tab order. | [Catalog rules](../src/Models.Tests/ReportTests.cs), [navigation](../tests/e2e/report-library.spec.js) and [keyboard order](../tests/e2e/report-charts.spec.js) |
| Requests | Catalog dates require ISO calendar dates. Opening, comparing and choosing the previous period fetches two full editions instead of four. The three authorized history reads remain. A publication change triggers a fresh read. | [REST examples](report-editions.md#search-the-catalog) and [request counts](../tests/e2e/report-library.spec.js) |
| Upgrade | The populated rehearsal accepts the previous stable tag. | [Predecessor verification](predecessor.md) |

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
The [populated upgrade and rollback rehearsal](predecessor.md) passed from
stable v3.1.0 (880dfa6) to the RC.2 Debug host and back to the original binary
using a quarantined restore in disposable PostgreSQL 17. All three stages
reported schema 030 with no migrations applied. Both filtered reports
(the original and its correction) retained their exact value of 20 and their
chart settings. The unfiltered control remained 32. The upgraded reader found
both reports by filter and the service grant was refused. After restoration,
the two reports required fresh approval, schedules were paused, grants were
revoked and the old public link was unavailable.

RC.2 checks passed for 188 .NET tests, 197 client tests, four default
integration workflows and three additional access, data and workspace regressions.
All 39 Chromium scenarios passed in the full browser run.
Type checking and solution formatting passed. All fixtures and screenshots use synthetic data.
The library regression uses eight pages and 24 editions, verifies a single
list request on entry, and checks keyboard focus, both themes, mobile layout,
deep links and expiry. A separate regression follows a change to row 105.

Additional RC.2 checks covered widths of 320, 375 and 720 pixels and two
corrections of the same original. Extracted text from a four-page A5 PDF kept
the long widget title and the four separate counts of one changed, one added,
one missing and ten unpaired rows. A complete weekday series for leap February
and March 2028 produced 17 unchanged pairs and ten unpaired dates. Expiry,
membership removal and page retirement during opening cleared the report.

```powershell
npm run typecheck
npm test
node tests/access.mjs
node tests/data.mjs
node tests/workspace.mjs
node tests/predecessor.mjs v3.1.0
npx playwright test
dotnet format src/MetricHarbor.slnx --no-restore --verify-no-changes
```

[Mobile report library](screenshots/report-library-mobile.png) ·
[Desktop search](screenshots/report-library.png) ·
[Target crossing](screenshots/report-summary.png)

The [accepted local baseline](capacity-diagnostics.md#accepted-local-baseline)
is unchanged. Performance testing requires a separate request.
