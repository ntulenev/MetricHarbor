# Try MetricHarbor locally

[Start the workspace](#start-locally) · [SQL demo](#load-the-demo-with-sql) · [REST demo](#load-the-demo-through-rest) · [First dashboard](#try-it) · [Visitor demo](#visitor-only-demo)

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

[setup.sql](../src/Persistence/Demo/setup.sql) is a standalone PostgreSQL transaction for schema 031. **Use a disposable local workspace only.** It creates the local portal administrator and two other sample accounts for the issuer at `http://localhost:5090`. It accepts an empty workspace even if you have already signed in locally. It refuses unrelated accounts or existing projects. Rerunning it after installation leaves the demo and your edits intact.

Refresh [Projects](http://localhost:5080) as **owner**. Engineering and Online Store each have a dataset with 42 observations, three metrics and a published two-page dashboard. [Try the filters](#try-it) to check the totals.

The two setup methods use the same short, daily portfolio. The store example groups orders by store and region. To chart weekly releases, choose the releases metric and set **Interval → week**. To model sales channels, define a text dimension for channel in a new dataset and include it in the orders metric. The independent browser setup uses different first administrators and exercises moving a widget between pages. For dense charts, use the arrows above the plot to compare four series at a time. **Series** lets you hide, isolate or restore a series even with direct labels. Use the arrow keys to inspect readings, Home and End to jump, and Escape to clear a pin. **View values** pages through every group in sets of 100. Choose **Actions → Download CSV** to save the complete result.

### Load the demo through REST

Alternatively, run `docker compose --profile sample run --rm seed` and refresh the page. This route uses the regular API and skips existing project addresses. Both methods set up the same sample roles. Sign in once as **operator** to register the unassigned account.

| Local account | Engineering | Online Store |
| --- | --- | --- |
| owner | Portal and project administrator | Portal and project administrator |
| editor | Project administrator | Viewer |
| reader | Viewer | Viewer |
| operator | Unassigned | Unassigned |

## Try it

On an active project, editors and project administrators can open **Project setup**.
The checklist reads the current project when you open it. Choose **Refresh progress**
after another member makes a change. Each check covers a project milestone, so
verify that the published widgets use the intended dataset before sharing.
Administrators define datasets. Editors can take over at the import step.
Use **Guide** for help or return to **Dashboards** at any time.

For a new dataset, an administrator can use **Suggest fields from CSV**.
Choose a delimiter and a UTF-8 file. Review the observation column, field types
and row keys. **Use suggested fields** fills the form. You can still change
the field definitions before creating the dataset. The browser inspects up to
100 complete rows within 128 KiB. Choose the file again for the import, confirm
the mapping and validate all rows before loading observations. Full validation
can catch errors beyond the sample.

In **Build your first metric**, choose the source, aggregation and unit. The guided
preview starts with 30 calendar days ending on the last observation in the dataset’s
time zone. Enable dimensions to use them for a test. In Online Store, sum `count`
in orders, enable Store and Region, and preview February 29, 2028 until March 1
(exclusive). Filter Store to `north` and break down by Region. The two regions
contribute 12 and 8 orders for a total of 20. The preview filter and dates only
apply to this calculation. **Save metric** is a separate step.

Choose **Dashboards → Start from a metric**. Select a metric version and an enabled
dimension, then check the dates. **Preview draft** calculates readings for both pages.
**Create draft** opens the designer. On Overview, the filter changes the KPI and trend.
The breakdown keeps all groups available for comparison. Move or resize widgets,
check both pages, then publish when ready. Select a bar on the published chart and
open its details to see the daily readings for that group.

1. Open **Online Store → Sales overview**. Set From to 2028-02-29 and Until to 2028-03-01. The orders KPI shows 25. Enter `north` for Store and apply the filters. The linked KPI shows 20 and the unlinked bar chart keeps both stores.
2. Open **Regions**. Follow the same steps in **Engineering** to see a different calculation for the same `volume` code and separate units.
3. Sign in as owner in development. Choose **Portal admin** to create a project with an existing user. In **Datasets**, use one required numeric column and a text row key. Observation time in UTC is always part of the key. Add records, then define a sum in **Metrics**.
4. Create a dashboard, add pages and sections, then add a widget. Use Data, Display and Filters to configure it. Apply changes, save the draft, preview and publish. Copy the page URL to share it with a project member. Revisions protect concurrent edits. Save a local copy before reloading a conflict.
5. For agent access see [REST and MCP access](access.md#rest-and-mcp-access). See [architecture](architecture.md) and [verification](implementation.md) for deployment boundaries and tests.

Choose **Guide** in the top bar to [explore with Nerpa](nerpa.md). You can also follow the [illustrated portal tour](portal-tour.md).

### Visitor-only demo

For a separate visitor-only installation run

```sh
docker compose -f compose.yaml -f compose.demo.yaml up -d --build
```

Open [the demo](http://localhost:5081) after seeding finishes. Only published synthetic data is visible. This stack has its own project name and database volume. The demo exposes no sign-in, raw observations, authoring endpoints or MCP. Use the same Compose files and `down` to stop a stack. Only for a disposable synthetic stack, add `--volumes` to erase that stack's data and session keys.

These Compose files are loopback-only development fixtures. They use a passwordless local issuer and a private PostgreSQL network with trust authentication. Do not expose either service to a network, reuse these volumes with real data or run these fixtures as production infrastructure.

## Inspect imports and replace a dataset

For the guided workflow, use [Imports and migration](migrations.md) to stage files, compare a replacement and switch compatible publications in one transaction. The manual steps below are available for individual widgets.

Open a dataset and expand a receipt in **Import history** to see its batch ID, actor and observation period. Use **Find receipt** with the full ID to look beyond the current page. For a rejected import, correct the indicated row or field and submit the corrected payload under a new ID.

In **Schema settings**, select **Check affected widgets** to see the draft and published pages using this source. For a replacement, create the new dataset, load matching observations and compare counts, periods and totals. Use **Metrics → Revise** to select the new source and test the result before saving. Update the metric version in each affected widget, preview and publish each dashboard. Verify the values as a viewer. Keep the original dataset while any historical metric definition refers to it. A version leaves the published catalog when no published widget uses it.

## Deployment and verification

The release targets PostgreSQL 17 and a single web replica. The running version appears on the sign-in page, in the navigation and at `/version`. Run the migration job before serving traffic. New projects are private. The Helm chart disables anonymous viewing installation-wide unless explicitly enabled.

### Routine testing

Run `npm test` for the .NET and client unit tests and regression integrations
against disposable databases. See [local verification](implementation.md#current-default)
for prerequisites and optional suites. Performance tests run only on request.

For a shared installation, read [deployment and recovery](deployment.md) and [monitoring](operations.md). For local disk maintenance, see [cleanup after a merge](implementation.md#after-each-merge).

[Back to MetricHarbor](../README.md)
