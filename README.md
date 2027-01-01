# MetricHarbor

![MetricHarbor sign-in page overlooking a snowy harbour in daylight](docs/screenshots/sign-in.png)

MetricHarbor is a self-hosted dashboard builder for project teams. Bring in observations through the editor, REST or an ingestion agent. Build multiple dashboards for each project, explore the numbers behind a chart and compare saved reports over time.

[Get started](docs/getting-started.md) · [Load the SQL demo](docs/getting-started.md#load-the-demo-with-sql) · [Meet Nerpa](docs/nerpa.md) · [Portal screenshots](#portal-screenshots) · [Release history](docs/release-history.md)

![Sales overview showing 335 orders, daily trends and totals by store](docs/screenshots/sales-overview.png)

## Meet Nerpa

<img src="src/MetricHarbor/wwwroot/nerpa.webp" width="88" alt="Nerpa, a harbour seal in an orange hat">

Open **Guide** in the top bar. Nerpa follows you from a dashboard to the metric behind a chart. Choose **Show me** to locate a control, or pick a topic to read ahead. [Try the guided walkthrough](docs/nerpa.md).

![Nerpa explaining how to inspect a dashboard chart](docs/screenshots/nerpa-day.png)

## Guides

| What you want to do | Where to start |
| --- | --- |
| Compare projects | [Portfolio access, trends and combined readings](docs/portfolios.md) |
| Operate several teams | [Lead checklist and inbox](docs/team-operations.md) · [Agent deliveries](docs/team-operations.md#agent-deliveries) · [Project standards](docs/templates.md#project-standards) |
| Try a sample workspace | [Local setup](docs/getting-started.md) · [Demo accounts](docs/getting-started.md#load-the-demo-through-rest) · [Illustrated tour](docs/portal-tour.md) |
| Explore a dashboard | [Reader controls](docs/daily.md) · [Charts](docs/visualizations.md) · [Saved views](docs/live-views.md) · [Report editions](docs/report-editions.md) |
| Follow up on a report | [Record a decision, assign an owner and review the saved reading](docs/report-editions.md#follow-up-on-a-reading) |
| Build and publish | [Guided project setup](docs/getting-started.md#try-it) · [Layouts](docs/report-layouts.md) · [Templates](docs/templates.md) · [Targets](docs/goals.md) · [Calculations](docs/analytics.md) |
| Manage access | [Users and roles](docs/access.md#users-and-roles) · [Anonymous viewing](docs/access.md#anonymous-viewing) · [REST and MCP setup](docs/access.md#rest-and-mcp-access) |
| Maintain project data | [Imports and migration](docs/migrations.md) · [Quality checks](docs/quality.md) · [Backups](docs/backups.md) |

## Releases and maintenance

- [Release history and upgrade notes](docs/release-history.md) · [Roadmap to 4.0](docs/roadmap-4.0.md) · [Earlier milestones](docs/roadmap.md) · [Public link migration](docs/public-sharing.md)
- [Deployment and recovery](docs/deployment.md) · [Company logo text](docs/deployment.md#company-name) · [Monitoring](docs/operations.md) · [Capacity baseline](docs/capacity-diagnostics.md#accepted-local-baseline)
- [Architecture](docs/architecture.md) · [Tests](docs/implementation.md) · [Cleanup scripts](docs/implementation.md#after-each-merge)
- [API reference](docs/api.md) · [OpenAPI](docs/openapi.json) · [MCP tools](docs/mcp.json)

## Portal screenshots

Expand a group to view the pages or follow the [step-by-step tour](docs/portal-tour.md). All examples use fictional data.

<details>
<summary>Sign-in, projects and favorites</summary>

![Night theme with illuminated harbour windows and a moonlit fjord](docs/screenshots/sign-in-night.png)

![Engineering and Online Store in the project directory](docs/screenshots/projects.png)

![Online Store dashboard list with Sales overview published](docs/screenshots/dashboards.png)

</details>

<details>
<summary>Nerpa on mobile and in a metric preview</summary>

<img src="docs/screenshots/nerpa-phone.png" width="320" alt="Nerpa guiding a reader on a phone">

![Nerpa explaining the result of a metric preview](docs/screenshots/nerpa-result.png)

</details>

<details>
<summary>Reports, saved editions and comparisons</summary>

![Reader searching the project report library across eight pages](docs/screenshots/report-library.png)

![A comparison showing the shipment target crossing from 30 to 40](docs/screenshots/report-summary.png)

![Saved sales report with interactive order charts and export controls](docs/screenshots/report-edition.png)

</details>

<details>
<summary>Interactive charts, filters and drill-downs</summary>

![Daily orders with the leap-day reading pinned and both groups identified](docs/screenshots/chart-reading.png)

![Daily order volumes as a line and bars](docs/screenshots/timeline-light.png)

<img src="docs/screenshots/timeline-dark.png" width="390" alt="Night mode with two stacked timelines">

![Weekly releases with the point menu pinned](docs/screenshots/weekly-detail.png)

![Search and select teams](docs/screenshots/filter-selection.png)

![Service detail table with exact group count and a daily breakdown](docs/screenshots/service-ranking.png)

![Ranked service totals for one team and selected week](docs/screenshots/service-ranking-night.png)

</details>

<details>
<summary>Example dashboards and targets</summary>

![Sales dashboard filtered to north on 29 February 2028](docs/screenshots/filtered-sales.png)

![Regional sales chart and order totals for Central, Coast and Hills](docs/screenshots/regions.png)

![Release volume, daily trends and releases by team](docs/screenshots/delivery-overview.png)

![Daily lead time by service and a table of releases](docs/screenshots/services.png)

![Delivery targets showing weekly KPIs, the previous period and targets by route](docs/screenshots/delivery-targets.png)

</details>

<details>
<summary>Designer, templates and viewer preview</summary>

![Daily orders selected with metric, chart type, interval and grouping controls](docs/screenshots/designer.png)

![Sales overview draft with the option to return to the designer](docs/screenshots/preview.png)

![Mapping the required releases metric and dimensions](docs/screenshots/template-mapping.png)

![Preview of a new release dashboard before creation](docs/screenshots/template-review.png)

![Review of the destination's KPI, trend and ranked breakdown](docs/screenshots/template-review-night.png)

</details>

<details>
<summary>Metrics, calculations and datasets</summary>

![Discovery for the Delivery category](docs/screenshots/metric-discovery.png)

![Metric catalog and preview of the Orders calculation](docs/screenshots/metrics.png)

![Orders metric editor showing a sum over the count field](docs/screenshots/metric-editor.png)

![Orders dataset with its code, time zone, version and field count](docs/screenshots/datasets.png)

![Defining a warehouse row key and numeric units field](docs/screenshots/dataset-builder.png)

![Filtered observations, row editor and accepted batch of 42 rows](docs/screenshots/observations.png)

</details>

<details>
<summary>Project settings, imports, backups and corrections</summary>

![Project settings and landing page](docs/screenshots/settings.png)

![Backup center with scope and permissions](docs/screenshots/backups.png)

![Import workflow and source impact](docs/screenshots/imports.png)

![Column mapping, time format and null policy](docs/screenshots/mapping.png)

![File preview with insert and update counts](docs/screenshots/delivery-preview.png)

![Delivery health, corrections and member review](docs/screenshots/health.png)

![Observation search and correction review](docs/screenshots/corrections.png)

![Comparison before restoring a publication as a new draft](docs/screenshots/history.png)

</details>

<details>
<summary>Accounts, roles, integrations and audit log</summary>

![Portal admin with project creation, archive controls and the list of registered accounts](docs/screenshots/portal-admin.png)

![Members page ready to assign the operator account the editor role in Online Store](docs/screenshots/members.png)

![Reader grant for Orders and the form for creating a separate data writer grant](docs/screenshots/integrations.png)

![Reader and writer grants with expiry, last use and individual Revoke buttons](docs/screenshots/grants.png)

![Project audit log showing changes to a role, public access and integration grants](docs/screenshots/audit.png)

</details>

<details>
<summary>Visitor access and mobile layouts</summary>

![Members shows Sales overview as the approved revision and offers to replace or disable the visitor link](docs/screenshots/sharing.png)

![A visitor reading the approved Sales overview without private project navigation](docs/screenshots/public-viewer.png)

![Sales overview in the read-only visitor portal](docs/screenshots/visitor.png)

![Sales dashboard with vertically stacked widgets on a narrow phone screen](docs/screenshots/mobile.png)

</details>
