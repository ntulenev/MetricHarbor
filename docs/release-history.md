# MetricHarbor release history

[4.x](#4x) · [3.x](#3x) · [2.x](#2x) · [1.x](#1x) · [Earlier performance measurements](#earlier-performance-measurements) · [Roadmap](roadmap.md)

## 4.x

**[4.0.0-rc.9](release-4.0.md)** distinguishes setup from writer receipt checks, opens reporting queues directly and shows incomplete pairs beside portfolio rates. Writer instructions include the grant ID for reconciling REST and MCP deliveries. Schema 034 is unchanged.

**[4.0.0-rc.8](release-4.0.md)** preserves partial-input warnings through derived readings, identifies historical validation counts, protects owner handovers and explains source widgets. Report capture rejects populated bodies. The database remains on schema 034.

**[4.0.0-rc.7](release-4.0.md)** withholds decisions on partial sums, validates filters across the API and MCP and carries compared dates to the published source. Schema 034 separates feed ownership from hourly delivery checks.

**[4.0.0-rc.6](release-4.0.md)** carries partial-sum warnings through charts, exports, REST and MCP. It pins manual deliveries to a dataset, preserves drafts after concurrent edits and helps readers recover from invalid portfolio selections. Schema 033 is unchanged.

**[4.0.0-rc.5](release-4.0.md)** rejects ambiguous import URLs, checks current writer receipts and refreshes reporting results. Portfolio flags partial sums, identifies unsupported prepared values and preserves selections when opening a source. The installation stays on schema 033.

**[4.0.0-rc.4](release-4.0.md)** validates agent requests, preserves portfolio selections, shows missing days and reporting queues, and distinguishes imported packages from verified local backups. It retains schema 033.

**[4.0.0-rc.3](release-4.0.md)** checks historical reporting scope, prevents unsafe addition across projects and reconciles unchanged file inputs. It adds review of schema changes during repair, signed portfolio trends and full rejected import history. Back up before upgrading to schema 033.

**[4.0.0-rc.2](release-4.0.md)** ties manual corrections to the rejected batch, flags incomplete portfolio readings and counts actual changes and distinct keys in automated deliveries. Existing schema 032 installations need no new migration.

**[4.0.0-rc.1](portfolios.md)** introduces a read-only portfolio for up to five member projects. It checks live publication pins and supports explicitly confirmed, compatible sums and paired rates. It uses schema 032. The stable release remains 3.4.0.

## 3.x

**[3.8.0-rc.1](templates.md#project-standards)** adds portable, versioned project standards. Review datasets, calculations and published layouts separately in each destination.

**[3.7.0-rc.1](team-operations.md#agent-deliveries)** adds scoped writer instructions, row diagnostics, receipt reconciliation and manual review above 25 replacements per automated batch.

**[3.6.0-rc.1](team-operations.md)** adds the operations overview, lead checklist and daily or weekly notices. Migration 032 supports monthly checks and weekday grace.

**[3.5.0-rc.1](retention-3.5.md)** adds calendar forecasts, backup verification details, isolated recovery checks and optional company branding. The catalog limit stays at 200 editions.

**[MetricHarbor 3.4.0](release-3.4.md)** lets project editors and administrators track a decision on a specific saved reading, assign work and review its history. Migration 031 adds private decision revisions. The stable release preserves unsaved notes when a linked issue closes and improves narrow-screen reading selection.

**[MetricHarbor 3.3.0](release-3.3.md)** guides administrators and editors from a CSV sample to an editable two-page draft. Administrators can compare a portal reading with generated REST and Client MCP requests. The stable release improves date selection, optional blank cells and the handoff to editors. Schema 030 is unchanged.

**[MetricHarbor 3.2.0](release-3.2.md)** includes the project-wide **Reports** library, previous-period suggestions and a change summary that links each KPI or change category to its exact readings. [Nerpa’s in-app guide](nerpa.md) explains metrics, charts and saved reports. Schema 030 is unchanged from 3.1.0.

**[MetricHarbor 3.1.0](release-3.1.md)** adds [interactive report history](report-editions.md), comparisons across reporting periods, searchable corrections and print or PDF output. Older captures keep their exact values.

**[MetricHarbor 3.0.1](release-3.0.md)** clarifies favorite sync and empty dashboards, improves report recovery and protects active test runs during cleanup. It uses the same database schema as 3.0.0.

**Upgrading from 2.x retires every existing public link.** Before migration 030, inventory clients and back up the database, keys and settings together. Reapprove the dashboards visitors should see and move public API clients to v2. See the [migration guide](public-sharing.md), [release checks](acceptance-3.0.md) and [local performance limits](capacity-diagnostics.md#accepted-local-baseline).

## 2.x

**[2.16.0-rc.1](release-2.16.md)** adds the recurring review inbox, report subscriptions and a public sharing inventory.

**[2.15.0-rc.1](release-2.15.md)** adds [dated report editions](report-editions.md), approvals, live comparisons, revisions and CSV downloads.

**[2.14.0-rc.1](release-2.14.md)** adds [named personal and team views](live-views.md), cross-device favorites and repair of stale selections.

**[2.13.0-rc.2](release-2.13.md)** adds daily metric alerts. Open **Project health → Alert center**
to configure rules, respond to incidents and subscribe to grouped email or webhook notifications.
Members can inspect active issues and recent changes on published dashboards.

**[2.12.1](release-2.12.md)** adds [statistical calculations, time analysis,
interactive filtering, designer tools and reading quality](analytics.md).
Open **Info** on a time series to check missing periods and unusual readings.

**2.11.0-rc.2** adds compact reports, chart tabs, optional record tables and
readable project links. Readers can star dashboards, preview a metric in place,
and open a widget’s **Actions** menu to compare sums or download CSV.
The **Info** button explains the calculation and filters. Choose **Preview with these
filters** to explore the same reading. Fixed periods, complete calendar months and
unfiltered widgets are labeled on the report.

[Design a report](report-layouts.md) · [Reader controls](daily.md) ·
[2.11 release checks and upgrade guide](release-2.11.md)

**2.10.0-rc.1** adds stacked bars, heatmaps and dual-axis charts.
In the designer, select a widget and open **Data** to choose a chart.
Use **Expand** for a larger view, inspect values with the keyboard or
pointer, and select legend entries to focus on individual groups.

[Choose a chart and try the SQL demo](visualizations.md) ·
[2.10 release checks and upgrade guide](release-2.10.md)

**2.9.0-rc.1** adds dated chart events, section descriptions and formatted
text blocks. In the designer, select a dated line or bar chart and choose
**Add event**. Use **Add content** beside a section heading to explain the
numbers. Both start as member-only content and follow the dashboard's publication history.

[Try the example and review visibility](dashboard-context.md) ·
[2.9 release checks and upgrade guide](release-2.9.md)

**2.8.0-rc.1** adds dashboard proposals. A project administrator can grant an external
assistant access to published metric definitions for selected datasets. In
**Dashboards → Review proposals**, an editor can check the bindings, see what
changed since submission and preview the charts with live data. **Adopt as draft**
opens the ordinary designer. Publication remains a separate decision.

[Set up an author and try a proposal](proposals.md) ·
[2.8 release checks and upgrade guide](release-2.8.md)

**2.7.0-rc.1** adds daily and weekly delivery checks. In **Project health**,
open **Reporting window** to define a deadline, required groups and a minimum
row count. **Quality inbox** connects each affected period to receipts,
dashboards and corrections. Assign an editor, record a private note and
check whether the repair restored coverage.

[Configure delivery quality](quality.md) ·
[Connect a notifier](quality.md#connect-an-external-notifier) ·
[2.7 release checks and upgrade guide](release-2.7.md)

**2.6.0-rc.1** lets editors reuse a published dashboard in an existing
project. Find the right metric version, map each dimension and review
the result against local data before creating a draft. In this example,
the East squad recorded 171 releases. The source and destination both
have a metric called `volume`, but one measures releases and the other
measures orders.

![Review of the destination's KPI, trend and ranked breakdown](screenshots/template-review-night.png)

[Reuse a dashboard](templates.md) ·
[2.6 release checks and upgrade guide](release-2.6.md)

**2.5.0-rc.1** lets readers open a published breakdown from a chart, combine
multiple filter values and rank groups by their current value or change.
In the example, select a week on Stability to see releases by service for
that team. Use Back to return to the same point.

![Ranked service totals for one team and selected week](screenshots/service-ranking-night.png)

[Configure and use detail pages](exploration.md) ·
[2.5 release checks and upgrade guide](release-2.5.md)

**2.4.0-rc.1** introduced versioned targets, previous-period KPI comparisons,
percentages calculated from paired totals, and target lines on charts.
In this example, 2,520 of 2,800 deliveries arrived on time. That is 90%,
down 3 percentage points from the prior week and below the 95% goal.

![Delivery targets showing weekly KPIs, the previous period and targets by route](screenshots/delivery-targets.png)

[Dark theme](screenshots/delivery-targets-night.png) ·
[Phone layout](screenshots/delivery-targets-mobile.png) ·
[Set up targets and comparisons](goals.md) ·
[2.4 release checks and upgrade guide](release-2.4.md)

- [2.3 candidate and migration guide](release-2.3.md)
- [2.2 changes and verification](release-2.2.md)
- [2.1 release and upgrade guide](release-2.1.md) and [performance measurements](release-2.1.md#reference-workload)
- [2.0 release and upgrade guide](release-2.0.md), [capacity and recovery limits](release-2.0.md#capacity-and-recovery) and [roadmap](roadmap-2.0.md)

## 1.x

- [1.1 release notes](corrections.md) and [capacity results](corrections.md#capacity-and-limits)
- [1.0 archive](release.md)

## Earlier performance measurements

These results describe the original test runs for their respective releases. For current comparison criteria see the [accepted local baseline](capacity-diagnostics.md#accepted-local-baseline).

**The 2.6 run missed its latency target.** All 2,620 opens returned the
expected readings. Twenty-five of 28 conditions met both targets. All staggered
starts and two-year reads passed. Three simultaneous 25-reader conditions
missed the chart target. Review the [2.6 timings](release-2.6.md#capacity-results)
and complete [installation acceptance](deployment.md) before relying on the portal at your site.

**2.2.0 capacity check.** The ten-browser test returned correct totals in 480 opens. Five of sixteen
conditions met the latency targets. Review the [p95 results](release-2.2.md#capacity-and-recovery)
before sizing an installation.

[Back to MetricHarbor](../README.md)
