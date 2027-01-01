# Reuse a dashboard in an existing project

## Project standards

Starting with 3.8.0-rc.1, administrators can use **Project setup → Project standards**.
Choose a name and a three-part version. Select the datasets whose current definitions and
latest calculations should travel together. Choose published layouts separately.
Review the downloaded JSON before distributing it. Schema labels, allowed values,
metric conditions, descriptions and thresholds can be sensitive. The portal leaves
out observations, project identities, service grants and source owners.

Keep the original file and version with the team. Open it separately in each
destination. Check the destination name and address, compare local and proposed
definitions and confirm each change. Start with missing datasets. A schema conflict
requires explicit migration. A changed calculation can create a new local version,
leaving old publications pinned. Inspect the local owner before adopting a metric.
For each layout, map dimensions, select the matching local metric revisions, and
preview a new draft. Publication and visitor approval remain separate.

Reopen the same file to resume after a failed request. The comparison uses current
objects and the layout ID avoids duplicate adoption. The audit log records local
actions. The distributor maintains version labels and files. A rollout
is a sequence of reviewed changes. If you need to reverse one, keep the old
dashboard published and review a new metric version from the previous file.

## Individual dashboards

An editor can bring a published dashboard into another project and connect
it to that project's metrics. The recipient needs editing rights in the
destination. The two projects keep their own data and permissions. Use a
[project backup](backups.md) if you also need to restore observations.

## Find a metric

Open **Metrics**, type a name, code, category or owner and press Enter.
Search ignores case. **Clear search** restores the list. Open the grain and
publication count under a metric name to check the time zone, groupable
dimensions, field types, last delivery and freshness limit. Follow a listed
dashboard to inspect the publication using that exact version.

![Looking up a delivery metric and its dimensions](screenshots/metric-discovery.png)

- Editors and administrators can check unpublished versions. Revising a
  category creates a new metric version. Existing dashboards keep their pins.
- Viewers see published versions. A service sees only versions within its
  grant and links to publications it can read in full. The current version
  indicator is relative to that audience.
- Visitors can read the metric labels for approved dashboard widgets.
  Metric discovery and general metric previews require sign-in.

## Save a published layout

On **Dashboards** in the source project, choose **Save template** beside the
publication. Review titles, codes, target values and dates before sharing
the downloaded `dashboard.template.json`. An unpublished edit stays in the
source. If the publication changes, reload the list and review it again.

The file contains the page and section order, start page, dates, widget
settings, labels and required metric and field descriptions. It includes
target settings for widgets that display them. Internal detail links use
page positions. Other links require new destinations.

The export omits observations, filter values, source object identifiers,
member accounts, permissions, service grants and public addresses. Labels
with URLs, email markers or GUIDs can block export. Authors must still
check free text for sensitive information. Each export receives a fresh
template ID. Keep the original file for retries.

## Connect the destination

1. Open an existing project and choose **Dashboards → Use a template**.
   Select the JSON file (up to 2 MiB) and name the new dashboard.
2. Select a local metric version for each requirement. Matching codes can
   have different meanings. The portal leaves every selection empty at
   first. Check the unit, calculation, grain and destination time zone.
3. Map each required dimension to a distinct local dimension of the same
   type. Enter a new value for each fixed restriction. Select a published
   page in this project for each link outside the original dashboard.
4. Resolve the messages beside the requirements. A widget that displays
   a target needs one on the selected version. The review shows both
   targets so you can check differences.
5. Choose **Preview draft**. Check the local readings, dates, restrictions,
   detail destinations and eventual audience. **Change mapping** keeps your
   choices. **Cancel** exits before any dashboard is saved.

![Mapping releases, team and service to local fields](screenshots/template-mapping.png)

For example, the synthetic Engineering and Online Store projects both use
`volume`. Engineering counts releases and Online Store counts orders. The
orders version fails the unit check. Choose **Deployments v1**, map **Team**
to **Squad** and **Service** to **Component**, then enter **East** for the
KPI restriction. For 23–29 February 2028, East has 171 releases. The chart
still shows both squads because the restriction applies to the KPI alone.

![Reviewing local totals, a daily trend and a ranked table](screenshots/template-review.png)

## Create and publish

**Create draft** writes one new dashboard with fresh page, section and
widget IDs. Other dashboards stay intact. The saved draft uses local
metric versions and continues to read local data as it changes. Check
the designer and select **Publish** separately. Read the audience prompt
before confirming. A project administrator must approve the resulting
publication separately before visitors can access it.

If the project's audience changed, refresh and check it again. A failure
during creation rolls back the dashboard, revision and metric references.
Opening the same file in the same project again returns the existing
dashboard, preserving edits. To create a separate copy, save a new export
and use a distinct name.

## REST workflow

Use the [OpenAPI contracts](openapi.json) and an authorized caller.
Paths below are relative to `/api/v1/projects/{projectId}`.

| Request | What to send or check |
| --- | --- |
| `GET /metric-discovery?search=delivery` | Page through visible versions with `cursor` and `limit`. Visitors can only read pinned definitions for an approved dashboard through [public links](api.md#public-links). |
| `GET /dashboards/{id}/template?publication=N` | Use the current published revision in the source project. Keep the returned template ID. |
| `POST /dashboards/templates/preview` | In the destination, send a `TemplatePlan` containing the template, new name, ordered metric bindings and one choice per widget in page and section order. Use an empty object for a widget with no local choice. |
| `POST /dashboards/templates/apply` | Send the reviewed plan with the returned `audienceRevision` in `If-Match`. Check `existing` before proceeding. A new draft is unpublished. |
| `POST /dashboards/{id}/publish?audienceRevision=N` | After confirming the current audience, supply the project revision in the query and the draft revision in `If-Match`. |

Preview reads at most 100,000 points across the dashboard. Apply checks
access, bindings, links and readings again. A new draft records a
`dashboard.template` audit event. The existing MCP tools are unchanged.

The [fixture](../build/template-demo.mjs) and [browser test](../tests/e2e/templates.spec.js)
show the complete sequence against a disposable SQL demo. The fixture
adds a local deployment history to the base demo for this exercise.
