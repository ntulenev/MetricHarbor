# Illustrated portal tour

[Dashboard templates](#reuse-a-dashboard) · [Chart exploration](#explore-a-reading) · [Project operations](#project-operations) · [More pages](#more-portal-pages)

[Set up the demo](getting-started.md) or [open Nerpa’s guide](nerpa.md). For screenshots of roles, sharing and integrations, see [accounts and access](access.md).

## Reuse a dashboard

Search by name, code, category or owner. Expand a metric to inspect its
dimensions, delivery time and affected publications.

![Discovery for the Delivery category](screenshots/metric-discovery.png)

Use **Save template** on a published dashboard and **Use a template** in
the destination project. Choose a compatible local version and supply
local filter values. The file carries no observations or grants.

![Mapping the required releases metric and dimensions](screenshots/template-mapping.png)

Preview the destination's readings and check who would see the result.
**Cancel** leaves this project unchanged. **Create draft** saves the
design. **Publish** requires a separate audience confirmation.

![Preview of a new release dashboard before creation](screenshots/template-review.png)

## Explore a reading

The [example dashboards](../build/explore-demo.mjs) extend the Engineering fixture
in a disposable installation. A reader can inspect a weekly point with a mouse,
keyboard or touch and open details for a single team.

![Weekly releases with the point menu pinned](screenshots/weekly-detail.png)

Choose one or several teams. Widgets show their own local and date restrictions.

![Search and select teams](screenshots/filter-selection.png)

Rank the matching services by releases or by change. The full list and CSV
remain available when the dashboard shows only the first few rows.

![Service detail table with exact group count and a daily breakdown](screenshots/service-ranking.png)

## Project operations

These views use the fictional data from [the SQL setup](getting-started.md#load-the-demo-with-sql).

[Project settings](daily.md) keep project addresses stable. Select a preferred dashboard and landing page,
review a diff, then save against the revision that you opened.

![Project settings and landing page](screenshots/settings.png)

Use the [Backup center](backups.md) to create a private configuration copy, schedule full backups and verify recovery.

![Backup center with scope and permissions](screenshots/backups.png)

Choose a destination in [Imports and migration](migrations.md). The portal checks each chunk before applying a delivery.

![Import workflow and source impact](screenshots/imports.png)

![Column mapping, time format and null policy](screenshots/mapping.png)

![File preview with insert and update counts](screenshots/delivery-preview.png)

[Project health](daily.md) brings delivery times, access review and reversible corrections together.

![Delivery health, corrections and member review](screenshots/health.png)

![Observation search and correction review](screenshots/corrections.png)

![Comparison before restoring a publication as a new draft](screenshots/history.png)

## More portal pages

Expand a section to see the full pages.

<details>
<summary>Sign-in, projects and dashboard list</summary>

**Sign in** to the local workspace. Use the sun and moon button on the sign-in page or in the sidebar to switch between day and night. The browser remembers your choice.

![Daylight over the harbour on the sign-in page](screenshots/sign-in.png)

![Night theme with illuminated harbour windows and a moonlit fjord](screenshots/sign-in-night.png)

**Projects** shows your role, project administrators and the most recent upload.

![Engineering and Online Store in the project directory](screenshots/projects.png)

**Dashboards** lists publications and provides the entry point to the designer.

![Online Store dashboard list with Sales overview published](screenshots/dashboards.png)

</details>

<details>
<summary>Project reports and changes since the previous period</summary>

Open **Reports** to search across dashboard pages. Filter by dates, dashboard,
page, team view, completeness or correction status. A subscription is optional.
See the [report library guide](report-editions.md#find-a-report).

![Reader searching the project report library across eight pages](screenshots/report-library.png)

Choose **Compare editions**. Select **Use previous period** when a single complete
match exists, or choose a baseline manually. Select a changed KPI to inspect the exact row.

![A comparison showing the shipment target crossing from 30 to 40](screenshots/report-summary.png)

</details>

<details>
<summary>Historical dashboards and report comparisons</summary>

Open **Report editions** on a published page. Readers can inspect saved charts or
switch to **Exact values**. Choose **Compare editions** to compare reporting periods,
or **Print / Save PDF** to export every row. See [report editions](report-editions.md)
for eligibility, permissions and correction history.

![Saved sales report with interactive order charts and export controls](screenshots/report-edition.png)

</details>

<details>
<summary>Sales filters, regional totals and engineering dashboards</summary>

**Inspect a chart**

Hover or tap for the values at one date. Use the arrow keys to step through periods and
Escape to clear a reading. Select legend entries to hide or restore a series. Shift-select
to isolate one. On standard line and bar charts, to compare groups across legend pages, open **Series**, select up to
four groups and choose **Compare selected**. [Reading charts](daily.md#reading-charts) covers zoom, filters and exports.

[Stacked bars, heatmaps and dual axes](visualizations.md#read-the-values) have separate controls for zoom, group selection and reading missing values.

![Daily orders with the leap-day reading pinned and both groups identified](screenshots/chart-reading.png)

The portal draws daily, weekly and monthly series as SVG timelines.
Point to a date or use the arrow keys to inspect an exact value. Missing samples break the
line. The browser loads the full chart engine when a chart needs categories or
hourly labels. The following example uses two ungrouped charts in a synthetic workspace.

![Daily order volumes as a line and bars](screenshots/timeline-light.png)

<details>
<summary>Phone layout in night mode</summary>

<img src="screenshots/timeline-dark.png" width="390" alt="Night mode with two stacked timelines">

</details>

**Sales overview** shows 20 orders after applying the leap-day and north store filters. The unlinked chart still shows both stores.

![Sales dashboard filtered to north on 29 February 2028](screenshots/filtered-sales.png)

**Regions** pairs revenue with order counts for each region. Applied filters follow you between dashboard pages. Select **Reset filters** to return to the published period and all stores.

![Regional sales chart and order totals for Central, Coast and Hills](screenshots/regions.png)

**Delivery overview** shows the Engineering project in dark mode.

![Release volume, daily trends and releases by team](screenshots/delivery-overview.png)

**Services** compares the prepared lead time measurements with release counts.

![Daily lead time by service and a table of releases](screenshots/services.png)

</details>

<details>
<summary>Dashboard designer and viewer preview</summary>

**Edit dashboard** opens the page tree, widget grid and settings for the selected chart.

![Daily orders selected with metric, chart type, interval and grouping controls](screenshots/designer.png)

**Preview as viewer** shows how the draft will look before publication.

![Sales overview draft with the option to return to the designer](screenshots/preview.png)

</details>

<details>
<summary>Datasets, schema design, observations and import history</summary>

**Datasets** lists the current schemas for the project.

![Orders dataset with its code, time zone, version and field count](screenshots/datasets.png)

**New dataset** previews how the row key works. The Shipments example is an unsaved form.

![Defining a warehouse row key and numeric units field](screenshots/dataset-builder.png)

**Orders** lets you search observations, correct a row and inspect the original import.

![Filtered observations, row editor and accepted batch of 42 rows](screenshots/observations.png)

</details>

<details>
<summary>Metric catalog, calculation preview and editor</summary>

**Preview** calculates a metric for a date range. The leap-day total is 25 orders before filtering by store.

![Metric catalog and preview of the Orders calculation](screenshots/metrics.png)

**Revise** opens the metric definition and its allowed dimensions.

![Orders metric editor showing a sum over the count field](screenshots/metric-editor.png)

</details>

<details>
<summary>Read-only demo on desktop and mobile</summary>

Visitors can explore published dashboards and apply filters without signing in. Line charts label series at their endpoints when space permits. On narrower plots, use the key above the chart to show or hide series. **View values** opens the underlying numbers.

![Sales overview in the read-only visitor portal](screenshots/visitor.png)

![Sales dashboard with vertically stacked widgets on a narrow phone screen](screenshots/mobile.png)

</details>

## Refresh screenshots

To refresh the gallery, follow the [build and browser setup](implementation.md#repeat-from-a-checkout), then run `node build/screenshots.mjs` from the repository root. It launches a disposable PostgreSQL database and captures the running portal with Chromium.

[Back to MetricHarbor](../README.md)
