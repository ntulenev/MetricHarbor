# MetricHarbor

![MetricHarbor sign-in page overlooking a snowy harbour in daylight](docs/screenshots/sign-in.png)

A self-hosted dashboard builder for project teams. Bring calculated observations through the editor, REST or an ingestion agent. Each project can have multiple dashboards with their own pages. For example, Project AAA can have Stability, Code Quality and Time to Market dashboards sharing the same metrics and project access. There are no external collectors. All fixtures and examples are fictional.

[Start locally](#start-locally) · [SQL demo setup](#load-the-demo-with-sql) · [Users and roles](#users-and-roles) · [Anonymous viewing](#anonymous-viewing) · [REST and MCP access](#rest-and-mcp-access) · [Portal screenshots](#portal-screenshots)

![Sales overview showing 335 orders, daily trends and totals by store](docs/screenshots/sales-overview.png)

## Release and operations

**[MetricHarbor 3.2.0-rc.1](docs/release-3.2.md)** adds a project-wide **Reports** library, previous-period suggestions and a change summary that links each KPI or change category to its exact readings.

**[MetricHarbor 3.1.0](docs/release-3.1.md)** adds [interactive report history](docs/report-editions.md), comparisons across reporting periods, searchable corrections and print or PDF output. Older captures keep their exact values.

**[MetricHarbor 3.0.1](docs/release-3.0.md)** clarifies favorite sync and empty dashboards, improves report recovery and protects active test runs during cleanup. It uses the same database schema as 3.0.0.

**Upgrading from 2.x retires every existing public link.** Before migration 030, inventory clients and back up the database, keys and settings together. Reapprove the dashboards visitors should see and move public API clients to v2. See the [migration guide](docs/public-sharing.md), [release checks](docs/acceptance-3.0.md) and [local performance limits](docs/capacity-diagnostics.md#accepted-local-baseline).

**[2.16.0-rc.1](docs/release-2.16.md)** adds the recurring review inbox, report subscriptions and a public sharing inventory.

**[2.15.0-rc.1](docs/release-2.15.md)** adds [dated report editions](docs/report-editions.md), approvals, live comparisons, revisions and CSV downloads.

**[2.14.0-rc.1](docs/release-2.14.md)** adds [named personal and team views](docs/live-views.md), cross-device favorites and repair of stale selections.

[2.3 candidate and migration guide](docs/release-2.3.md) · [2.2 changes and verification](docs/release-2.2.md) · [2.2 performance measurements](docs/release-2.2.md#capacity-and-recovery) · [2.1 release and upgrade guide](docs/release-2.1.md) · [2.1 performance measurements](docs/release-2.1.md#reference-workload) · [2.0 release and upgrade guide](docs/release-2.0.md) · [2.0 capacity and recovery limits](docs/release-2.0.md#capacity-and-recovery) · [Project backups](docs/backups.md) · [Imports and migration](docs/migrations.md) · [Daily operations](docs/daily.md) · [Roadmap to 2.0](docs/roadmap-2.0.md) · [1.1 release notes](docs/corrections.md) · [1.1 capacity results](docs/corrections.md#capacity-and-limits) · [1.0 archive](docs/release.md) · [Verification](docs/implementation.md) · [Helm deployment and recovery](docs/deployment.md) · [Monitoring](docs/operations.md) · [OpenAPI](docs/openapi.json) · [MCP tools](docs/mcp.json)

**[2.13.0-rc.2](docs/release-2.13.md)** adds daily metric alerts. Open **Project health → Alert center**
to configure rules, respond to incidents and subscribe to grouped email or webhook notifications.
Members can inspect active issues and recent changes on published dashboards.

**[2.12.1](docs/release-2.12.md)** adds [statistical calculations, time analysis,
interactive filtering, designer tools and reading quality](docs/analytics.md).
Open **Info** on a time series to check missing periods and unusual readings.

**2.11.0-rc.2** adds compact reports, chart tabs, optional record tables and
readable project links. Readers can star dashboards, preview a metric in place,
and open a widget’s **Actions** menu to compare sums or download CSV.
The **Info** button explains the calculation and filters. Choose **Preview with these
filters** to explore the same reading. Fixed periods, complete calendar months and
unfiltered widgets are labeled on the report.

[Design a report](docs/report-layouts.md) · [Reader controls](docs/daily.md) ·
[2.11 release checks and upgrade guide](docs/release-2.11.md)

**2.10.0-rc.1** adds stacked bars, heatmaps and dual-axis charts.
In the designer, select a widget and open **Data** to choose a chart.
Use **Expand** for a larger view, inspect values with the keyboard or
pointer, and select legend entries to focus on individual groups.

[Choose a chart and try the SQL demo](docs/visualizations.md) ·
[2.10 release checks and upgrade guide](docs/release-2.10.md)

**2.9.0-rc.1** adds dated chart events, section descriptions and formatted
text blocks. In the designer, select a dated line or bar chart and choose
**Add event**. Use **Add content** beside a section heading to explain the
numbers. Both start as member-only content and follow the dashboard's publication history.

[Try the example and review visibility](docs/dashboard-context.md) ·
[2.9 release checks and upgrade guide](docs/release-2.9.md)

**2.8.0-rc.1** adds dashboard proposals. A project administrator can grant an external
assistant access to published metric definitions for selected datasets. In
**Dashboards → Review proposals**, an editor can check the bindings, see what
changed since submission and preview the charts with live data. **Adopt as draft**
opens the ordinary designer. Publication remains a separate decision.

[Set up an author and try a proposal](docs/proposals.md) ·
[2.8 release checks and upgrade guide](docs/release-2.8.md)

**2.7.0-rc.1** adds daily and weekly delivery checks. In **Project health**,
open **Reporting window** to define a deadline, required groups and a minimum
row count. **Quality inbox** connects each affected period to receipts,
dashboards and corrections. Assign an editor, record a private note and
check whether the repair restored coverage.

[Configure delivery quality](docs/quality.md) ·
[Connect a notifier](docs/quality.md#connect-an-external-notifier) ·
[2.7 release checks and upgrade guide](docs/release-2.7.md)

**2.6.0-rc.1** lets editors reuse a published dashboard in an existing
project. Find the right metric version, map each dimension and review
the result against local data before creating a draft. In this example,
the East squad recorded 171 releases. The source and destination both
have a metric called `volume`, but one measures releases and the other
measures orders.

![Review of the destination's KPI, trend and ranked breakdown](docs/screenshots/template-review-night.png)

[Reuse a dashboard](docs/templates.md) ·
[2.6 release checks and upgrade guide](docs/release-2.6.md) ·
[Feature roadmap](docs/roadmap.md)

**2.5.0-rc.1** lets readers open a published breakdown from a chart, combine
multiple filter values and rank groups by their current value or change.
In the example, select a week on Stability to see releases by service for
that team. Use Back to return to the same point.

![Ranked service totals for one team and selected week](docs/screenshots/service-ranking-night.png)

[Configure and use detail pages](docs/exploration.md) ·
[2.5 release checks and upgrade guide](docs/release-2.5.md) ·
[Feature roadmap](docs/roadmap.md)

**2.4.0-rc.1** introduced versioned targets, previous-period KPI comparisons,
percentages calculated from paired totals, and target lines on charts.
In this example, 2,520 of 2,800 deliveries arrived on time. That is 90%,
down 3 percentage points from the prior week and below the 95% goal.

![Delivery targets showing weekly KPIs, the previous period and targets by route](docs/screenshots/delivery-targets.png)

[Dark theme](docs/screenshots/delivery-targets-night.png) ·
[Phone layout](docs/screenshots/delivery-targets-mobile.png) ·
[Set up targets and comparisons](docs/goals.md) ·
[2.4 release checks and upgrade guide](docs/release-2.4.md) ·
[Feature roadmap](docs/roadmap.md)

**The 2.6 local latency gate remains open.** All 2,620 opens returned the
expected readings. Twenty-five of 28 conditions met both targets. All staggered
starts and two-year reads passed. Three simultaneous 25-reader conditions
missed the chart target. Review the [2.6 timings](docs/release-2.6.md#capacity-results)
and complete [installation acceptance](docs/deployment.md) before relying on the portal at your site.

**2.2.0 capacity check.** The ten-browser test returned correct totals in 480 opens. Five of sixteen
conditions met the latency targets. Review the [p95 results](docs/release-2.2.md#capacity-and-recovery)
before sizing an installation.

The release targets PostgreSQL 17 and a single web replica. The running version appears on the sign-in page, in the navigation and at `/version`. Run the migration job before serving traffic. New projects are private. The Helm chart disables anonymous viewing installation-wide unless explicitly enabled.

### Routine testing

Run `npm test` for the .NET and client unit tests and regression integrations
against disposable databases. See [local verification](docs/implementation.md#current-default)
for prerequisites and optional suites. Performance tests run only on request.

## Start locally

Use Docker Compose v2.24.4 or newer with Linux containers. From the repository root run

```sh
docker compose up --build -d
```

Open [the workspace](http://localhost:5080) and choose **owner** at sign-in to start empty. To try the populated workspace, choose one of the setup methods below.

### Load the demo with SQL

Run these commands from the repository root after Compose finishes the migrations. They work in PowerShell and POSIX shells.

```sh
docker compose cp src/Persistence/Demo/setup.sql db:/tmp/setup.sql
docker compose exec -T db psql -X -U postgres -d harbor -v ON_ERROR_STOP=1 -f /tmp/setup.sql
```

[setup.sql](src/Persistence/Demo/setup.sql) is a standalone PostgreSQL transaction for schema 030. **Use a disposable local workspace only.** It creates the local portal administrator and two other sample accounts for the issuer at `http://localhost:5090`. It accepts an empty workspace even if you have already signed in locally. It refuses unrelated accounts or existing projects. Rerunning it after installation leaves the demo and your edits intact.

Refresh [Projects](http://localhost:5080) as **owner**. Engineering and Online Store each have a dataset with 42 observations, three metrics and a published two-page dashboard. [Try the filters](#try-it) to check the totals.

The two setup methods use the same short, daily portfolio. The store example groups orders by store and region. To chart weekly releases, choose the releases metric and set **Interval → week**. To model sales channels, define a text dimension for channel in a new dataset and include it in the orders metric. The independent browser setup uses different first administrators and exercises moving a widget between pages. For dense charts, use the arrows above the plot to compare four series at a time. **Series** lets you hide, isolate or restore a series even with direct labels. Use the arrow keys to inspect readings, Home and End to jump, and Escape to clear a pin. **View values** pages through every group in sets of 100. Download the full result from Details.

### Load the demo through REST

Alternatively, run `docker compose --profile sample run --rm seed` and refresh the page. This route uses the regular API and skips existing project addresses. Both methods set up the same sample roles. Sign in once as **operator** to register the unassigned account.

| Local account | Engineering | Online Store |
| --- | --- | --- |
| owner | Portal and project administrator | Portal and project administrator |
| editor | Project administrator | Viewer |
| reader | Viewer | Viewer |
| operator | Unassigned | Unassigned |

### Visitor-only demo

For a separate visitor-only installation run

```sh
docker compose -f compose.yaml -f compose.demo.yaml up -d --build
```

Open [the demo](http://localhost:5081) after seeding finishes. Only published synthetic data is visible. This stack has its own project name and database volume. The demo exposes no sign-in, raw observations, authoring endpoints or MCP. Use the same Compose files and `down` to stop a stack. Only for a disposable synthetic stack, add `--volumes` to erase that stack's data and session keys.

These Compose files are loopback-only development fixtures. They use a passwordless local issuer and a private PostgreSQL network with trust authentication. Do not expose either service to a network, reuse these volumes with real data or run these fixtures as production infrastructure.

## Inspect imports and replace a dataset

For the guided workflow, use [Imports and migration](docs/migrations.md) to stage files, compare a replacement and switch compatible publications in one transaction. The manual steps below are available for individual widgets.

Open a dataset and expand a receipt in **Import history** to see its batch ID, actor and observation period. Use **Find receipt** with the full ID to look beyond the current page. For a rejected import, correct the indicated row or field and submit the corrected payload under a new ID.

In **Schema settings**, select **Check affected widgets** to see the draft and published pages using this source. For a replacement, create the new dataset, load matching observations and compare counts, periods and totals. Use **Metrics → Revise** to select the new source and test the result before saving. Update the metric version in each affected widget, preview and publish each dashboard. Verify the values as a viewer. Keep the original dataset while any historical metric definition refers to it. A version leaves the published catalog when no published widget uses it.

## Try it

1. Open **Online Store → Sales overview**. Set From to 2028-02-29 and Until to 2028-03-01. The orders KPI shows 25. Enter `north` for Store and apply the filters. The linked KPI shows 20 and the unlinked bar chart keeps both stores.
2. Open **Regions**. Follow the same steps in **Engineering** to see a different calculation for the same `volume` code and separate units.
3. Sign in as owner in development. Choose **Portal admin** to create a project with an existing user. In **Datasets**, use one required numeric column and a text row key. Observation time in UTC is always part of the key. Add records, then define a sum in **Metrics**.
4. Create a dashboard, add pages and sections, then add a widget. Use Data, Display and Filters to configure it. Apply changes, save the draft, preview and publish. Copy the page URL to share it with a project member. Revisions protect concurrent edits. Save a local copy before reloading a conflict.
5. For agent access see [REST and MCP access](#rest-and-mcp-access). See [architecture](docs/architecture.md) and [verification](docs/implementation.md) for deployment boundaries and tests.

## Users and roles

### Register a user and manage accounts

1. Have the person sign in once through the configured identity provider. Their account appears in **Portal admin → Accounts**. In the local demo sign in as **operator**, sign out, then sign back in as **owner**.
2. As the portal administrator, open **Portal admin**. To create a project, enter a name and a unique address such as `weekly-orders`, choose an active **First administrator** and select **Create project**. You can also archive or restore projects here.
3. Use **Block** to suspend an account across the workspace. **Unblock** restores sign-in access. Blocking removes project administrator assignments, so reassign them explicitly if needed. Assign a second administrator before blocking, removing or demoting the last one.

The first portal administrator is identified by the configured `Identity__Issuer` and `Identity__Owner` (the provider's stable user subject). The portal administrator manages accounts, project lifecycle and administrator handover. In Members, use **Transfer administration** to replace an administrator with another active user. Portal operators can disable public access in an emergency. Reading project data, managing integrations and reviewing the audit log require the corresponding project role.

![Portal admin with project creation, archive controls and the list of registered accounts](docs/screenshots/portal-admin.png)

### Assign a project role

For a new member, ask them to sign in and open **Projects → My account ID**. A project administrator enters that UUID under **Members → Account ID**, chooses a role and verifies the returned name and ID before confirming. The project list shows only members. Only the portal administrator has the global directory. Audit dates use UTC and an exclusive end date.

For the demo, open **Online Store → Members** as **owner**. Select **operator** under **Account**, choose **editor** under **Role** and select **Assign role**. Verify the new row. Repeat with another role to replace it, or use **Remove** to end membership in this project. The same account can have different roles in different projects.

| Project role | What the person can do |
| --- | --- |
| Viewer | Explore published dashboards, apply filters and calculate published metrics. |
| Editor | Everything a viewer can do, plus read and edit observations, import data, review imports, revise metrics and design and publish dashboards. |
| Admin | Everything an editor can do, plus manage datasets, schemas, membership, anonymous viewing, integration grants and the project audit log. |

![Members page ready to assign the operator account the editor role in Online Store](docs/screenshots/members.png)

## Anonymous viewing

Every project starts private. In a regular installation that permits public viewing, a project administrator can share selected dashboard revisions with anyone who has the link.

1. Open **Members → Anonymous viewing**. Select the published dashboards you want visitors to see and choose **Review visitor access**.
2. Check each page, chart, filter, annotation, link and downloadable result. Use **Preview filter choices** to inspect observed labels for a date range. Visitors can change dates and linked filters. The data updates as observations change. Record tables, private context, drafts and links to unapproved dashboards stay private.
3. Choose **Approve visitor access**, then **Open viewer** to check the visitor experience before using **Copy link**. Review replaces the entire approved list. Publishing a new revision pauses visitor access to that dashboard until it is approved again.
4. To change the address, select **Replace the current link** before approval. **Disable anonymous viewing** immediately stops subsequent public reads. Archiving also switches access off. A restored project starts private. Already downloaded data cannot be recalled.

**Upgrading from 2.x** retires all previous addresses. Follow the [public sharing upgrade guide](docs/public-sharing.md) to review scope and move consumers to the [public v2 API](docs/api.md#public-links).

<details>
<summary>See the approval controls and the visitor’s dashboard</summary>

![Members shows Sales overview as the approved revision and offers to replace or disable the visitor link](docs/screenshots/sharing.png)

![A visitor reading the approved Sales overview without private project navigation](docs/screenshots/public-viewer.png)

</details>

The [visitor-only demo](#visitor-only-demo) is a separate installation. Use the regular workspace to configure individual public projects. A link to localhost only works on that machine.

## REST and MCP access

### Grant access to a service

Sign in as a **project administrator** and open **Online Store → Integrations**. Create a separate service identity for each connection at your issuer. Match **Subject** to the token's `sub` claim, select a profile, set a future expiry in local time, check **Orders**, then select **Grant access**. Repeat for the second row to run the example.

| Example subject | Profile | Allowed datasets | Intended use |
| --- | --- | --- | --- |
| `sample-reader` | Viewer | Orders | Read published metrics and dashboards through REST or the MCP client endpoint. |
| `sample-writer` | Data writer | Orders | Read the ingestion schema, validate and upsert batches and check their status through REST or the MCP admin endpoint. |

For assisted dashboard design, grant **Dashboard author** to a different
service subject and use the [authoring guide](docs/proposals.md).
The endpoint accepts proposed layouts and returns no readings.

The optional **Quality monitor** profile grants [read-only event access](docs/quality.md#connect-an-external-notifier) for selected datasets. Supply a separate API service identity for each notifier.

![Reader grant for Orders and the form for creating a separate data writer grant](docs/screenshots/integrations.png)

Each subject can have one unrevoked grant across the installation. Use a distinct subject for another project. The identity provider issues access tokens with `kind=service`, a matching `sub` and an audience for the selected resource. **Grant access** records the permissions in MetricHarbor. It does not generate a token.

### Connect a REST or MCP client

Use the full resource URL as the token audience. Send `Authorization: Bearer <access-token>` on each request. Configure an MCP client for **Streamable HTTP**, supply the endpoint and bearer header through its secret settings, then initialize the connection and list tools. Use a separate token for each audience.

| Interface | Local request base or endpoint | Required token audience | Local fixture resource |
| --- | --- | --- | --- |
| REST | `http://localhost:5080/api/v1` | `http://localhost:5080/api` | `api` |
| MCP reader | `http://localhost:5080/mcp/client` | `http://localhost:5080/mcp/client` | `mcp/client` |
| MCP author | `http://localhost:5080/mcp/author` | `http://localhost:5080/mcp/author` | `mcp/author` |
| MCP ingestion | `http://localhost:5080/mcp/admin` | `http://localhost:5080/mcp/admin` | `mcp/admin` |

For the local development stack only, a script can request a ten-minute token with `POST http://localhost:5090/fixture?sub=sample-reader&resource=api`. For MCP use the matching resource above and the corresponding subject. Outside the disposable stack use your trusted issuer and HTTPS.

### Verify both connections locally

Open **Online Store → Datasets → Orders** and copy the full browser URL. The project code is the first path segment. From the repository root with Node 24, replace the quoted argument below with that URL.

```sh
npm ci
node examples/local-access.mjs "http://localhost:5080/online-store/datasets/<datasetId>"
```

The [runnable example](examples/local-access.mjs) obtains three short-lived tokens in memory. It sends a REST `GET /api/v1/projects/{projectId}/metrics/volume/values?from=2028-02-29&to=2028-03-01`, calls `query_metric` on the reader connection and calls `get_dataset_schema` on the ingestion connection. It prints no tokens and changes no observations. The original demo returns

```text
REST volume 25
MCP volume 25
MCP dataset Orders
```

For a standalone REST request in PowerShell, use the same Orders URL when prompted.

```powershell
$orders = [uri](Read-Host 'Paste the Orders dataset URL')
$projectId = [guid]($orders.Fragment.TrimStart('#').Split('/')[0])
$token = Invoke-RestMethod -Method Post -Uri 'http://localhost:5090/fixture?sub=sample-reader&resource=api'
$headers = @{ Authorization = "Bearer $($token.access_token)" }
$uri = "http://localhost:5080/api/v1/projects/$projectId/metrics/volume/values?from=2028-02-29&to=2028-03-01"
(Invoke-RestMethod -Uri $uri -Headers $headers).points
```

For HTTP 401 check the issuer, audience and token expiry. For 403 check the profile and grant expiry. For 404 check the project ID, publication, dataset scope and revocation. See the [API and MCP reference](docs/api.md) for batch examples, tool arguments and revision headers.

### Review and revoke access

Return to **Integrations** and refresh to check **Last used**. Select **Revoke** and confirm to end access. Retire the corresponding credentials at your identity provider. For planned rotation, grant a separate replacement identity the minimum required scope, verify the new credentials with a read or validation call, switch the client, then revoke the old grant. Check the [rotation procedure](docs/api.md) before disabling the old identity.

![Reader and writer grants with expiry, last use and individual Revoke buttons](docs/screenshots/grants.png)

Open **Audit log** to review membership, public access and grant changes. Search for `role.editor`, `viewer.approve`, `viewer.disable` or `grant.issue` to find the steps above.

![Project audit log showing changes to a role, public access and integration grants](docs/screenshots/audit.png)

## Portal screenshots

### Reuse a dashboard

Search by name, code, category or owner. Expand a metric to inspect its
dimensions, delivery time and affected publications.

![Discovery for the Delivery category](docs/screenshots/metric-discovery.png)

Use **Save template** on a published dashboard and **Use a template** in
the destination project. Choose a compatible local version and supply
local filter values. The file carries no observations or grants.

![Mapping the required releases metric and dimensions](docs/screenshots/template-mapping.png)

Preview the destination's readings and check who would see the result.
**Cancel** leaves this project unchanged. **Create draft** saves the
design. **Publish** requires a separate audience confirmation.

![Preview of a new release dashboard before creation](docs/screenshots/template-review.png)

### Explore a reading

The [example dashboards](build/explore-demo.mjs) extend the Engineering fixture
in a disposable installation. A reader can inspect a weekly point with a mouse,
keyboard or touch and open details for a single team.

![Weekly releases with the point menu pinned](docs/screenshots/weekly-detail.png)

Choose one or several teams. Widgets show their own local and date restrictions.

![Search and select teams](docs/screenshots/filter-selection.png)

Rank the matching services by releases or by change. The full list and CSV
remain available when the dashboard shows only the first few rows.

![Service detail table with exact group count and a daily breakdown](docs/screenshots/service-ranking.png)

### Project operations

These views use the fictional data from [the SQL setup](#load-the-demo-with-sql).

[Project settings](docs/daily.md) keep project addresses stable. Select a preferred dashboard and landing page,
review a diff, then save against the revision that you opened.

![Project settings and landing page](docs/screenshots/settings.png)

Use the [Backup center](docs/backups.md) to create a private configuration copy, schedule full backups and verify recovery.

![Backup center with scope and permissions](docs/screenshots/backups.png)

Choose a destination in [Imports and migration](docs/migrations.md). The portal checks each chunk before applying a delivery.

![Import workflow and source impact](docs/screenshots/imports.png)

![Column mapping, time format and null policy](docs/screenshots/mapping.png)

![File preview with insert and update counts](docs/screenshots/delivery-preview.png)

[Project health](docs/daily.md) brings delivery times, access review and reversible corrections together.

![Delivery health, corrections and member review](docs/screenshots/health.png)

![Observation search and correction review](docs/screenshots/corrections.png)

![Comparison before restoring a publication as a new draft](docs/screenshots/history.png)

### More portal pages

Expand a section to see the full pages.

<details>
<summary>Sign-in, projects and dashboard list</summary>

**Sign in** to the local workspace. Use the sun and moon button on the sign-in page or in the sidebar to switch between day and night. The browser remembers your choice.

![Daylight over the harbour on the sign-in page](docs/screenshots/sign-in.png)

![Night theme with illuminated harbour windows and a moonlit fjord](docs/screenshots/sign-in-night.png)

**Projects** shows your role, project administrators and the most recent upload.

![Engineering and Online Store in the project directory](docs/screenshots/projects.png)

**Dashboards** lists publications and provides the entry point to the designer.

![Online Store dashboard list with Sales overview published](docs/screenshots/dashboards.png)

</details>

<details>
<summary>Project reports and changes since the previous period</summary>

Open **Reports** to search across dashboard pages. Filter by dates, dashboard,
page, team view, completeness or correction status. A subscription is optional.
See the [report library guide](docs/report-editions.md#find-a-report).

![Reader searching the project report library across eight pages](docs/screenshots/report-library.png)

Choose **Compare editions**. Select **Use previous period** when a single complete
match exists, or choose a baseline manually. Select a changed KPI to inspect the exact row.

![A comparison showing the shipment target crossing from 30 to 40](docs/screenshots/report-summary.png)

</details>

<details>
<summary>Historical dashboards and report comparisons</summary>

Open **Report editions** on a published page. Readers can inspect saved charts or
switch to **Exact values**. Choose **Compare editions** to compare reporting periods,
or **Print / Save PDF** to export every row. See [report editions](docs/report-editions.md)
for eligibility, permissions and correction history.

![Saved sales report with interactive order charts and export controls](docs/screenshots/report-edition.png)

</details>

<details>
<summary>Sales filters, regional totals and engineering dashboards</summary>

### Inspect a chart

Hover or tap for the values at one date. Use the arrow keys to step through periods and
Escape to clear a reading. Select legend entries to hide or restore a series. Shift-select
to isolate one. On standard line and bar charts, to compare groups across legend pages, open **Series**, select up to
four groups and choose **Compare selected**. [Reading charts](docs/daily.md#reading-charts) covers zoom, filters and exports.

[Stacked bars, heatmaps and dual axes](docs/visualizations.md#read-the-values) have separate controls for zoom, group selection and reading missing values.

![Daily orders with the leap-day reading pinned and both groups identified](docs/screenshots/chart-reading.png)

The portal draws daily, weekly and monthly series as SVG timelines.
Point to a date or use the arrow keys to inspect an exact value. Missing samples break the
line. The browser loads the full chart engine when a chart needs categories or
hourly labels. The following example uses two ungrouped charts in a synthetic workspace.

![Daily order volumes as a line and bars](docs/screenshots/timeline-light.png)

<details>
<summary>Phone layout in night mode</summary>

<img src="docs/screenshots/timeline-dark.png" width="390" alt="Night mode with two stacked timelines">

</details>

**Sales overview** shows 20 orders after applying the leap-day and north store filters. The unlinked chart still shows both stores.

![Sales dashboard filtered to north on 29 February 2028](docs/screenshots/filtered-sales.png)

**Regions** pairs revenue with order counts for each region. Applied filters follow you between dashboard pages. Select **Reset filters** to return to the published period and all stores.

![Regional sales chart and order totals for Central, Coast and Hills](docs/screenshots/regions.png)

**Delivery overview** shows the Engineering project in dark mode.

![Release volume, daily trends and releases by team](docs/screenshots/delivery-overview.png)

**Services** compares the prepared lead time measurements with release counts.

![Daily lead time by service and a table of releases](docs/screenshots/services.png)

</details>

<details>
<summary>Dashboard designer and viewer preview</summary>

**Edit dashboard** opens the page tree, widget grid and settings for the selected chart.

![Daily orders selected with metric, chart type, interval and grouping controls](docs/screenshots/designer.png)

**Preview as viewer** shows how the draft will look before publication.

![Sales overview draft with the option to return to the designer](docs/screenshots/preview.png)

</details>

<details>
<summary>Datasets, schema design, observations and import history</summary>

**Datasets** lists the current schemas for the project.

![Orders dataset with its code, time zone, version and field count](docs/screenshots/datasets.png)

**New dataset** previews how the row key works. The Shipments example is an unsaved form.

![Defining a warehouse row key and numeric units field](docs/screenshots/dataset-builder.png)

**Orders** lets you search observations, correct a row and inspect the original import.

![Filtered observations, row editor and accepted batch of 42 rows](docs/screenshots/observations.png)

</details>

<details>
<summary>Metric catalog, calculation preview and editor</summary>

**Preview** calculates a metric for a date range. The leap-day total is 25 orders before filtering by store.

![Metric catalog and preview of the Orders calculation](docs/screenshots/metrics.png)

**Revise** opens the metric definition and its allowed dimensions.

![Orders metric editor showing a sum over the count field](docs/screenshots/metric-editor.png)

</details>

<details>
<summary>Read-only demo on desktop and mobile</summary>

Visitors can explore published dashboards and apply filters without signing in. Line charts label series at their endpoints when space permits. On narrower plots, use the key above the chart to show or hide series. **View values** opens the underlying numbers.

![Sales overview in the read-only visitor portal](docs/screenshots/visitor.png)

![Sales dashboard with vertically stacked widgets on a narrow phone screen](docs/screenshots/mobile.png)

</details>

To refresh the gallery, follow the [build and browser setup](docs/implementation.md#repeat-from-a-checkout), then run `node build/screenshots.mjs` from the repository root. It launches a disposable PostgreSQL database and captures the running portal with Chromium.

## Local disk

`./build/Install-MergeCleanup.ps1` enables the post-merge hook for this checkout. Stop local builds before merging. The hook removes project outputs including temporary test runs, galleries and synthetic capacity dumps under `bin/TestRuns`. Save evidence outside those directories first. For another checkout, a custom hook or a manually resolved merge, run `./build/Clean.ps1 -Apply` after merging. See [cleanup and verification](docs/implementation.md#after-each-merge).

Run `./build/Clean.ps1` for a size preview or `./build/Clean.ps1 -Apply -WhatIf` to inspect removals. Stop builds, tests and local hosts before using `./build/Clean.ps1 -Apply`. Only direct bin and obj under solution projects are eligible. This includes local publish outputs there, so store archives elsewhere. The script refuses links, nested repositories and tracked outputs. It leaves node_modules, caches and Docker volumes alone. Run `dotnet restore src/MetricHarbor.slnx` afterwards. `./build/Test-Clean.ps1` exercises removal in a temporary Git repository.
