# Explain changes on a dashboard

An editor or project administrator can explain a reading with a dated event
or add text to a whole section. Both are part of the dashboard draft. A
reader's [personal notes](daily.md) and [quality inbox comments](quality.md)
remain separate.

## Try it with the SQL demo

1. Load the [sample workspace](getting-started.md#load-the-demo-with-sql) in a
   disposable installation. Open **Engineering → Dashboards** and edit
   **Delivery overview**.
2. Select the daily line chart and choose **Add event**. Select **release**,
   enter 25 February 2028 and use *Queue update* as the title. Enter
   *The new queue started processing Platform deliveries today.* Set the
   series value to `Platform` and apply to the draft.
3. Add a **maintenance** event from 27 through 29 February. Leave the series
   value blank so the event applies to the whole chart. Describe the affected
   window. Both events start with member-only visibility.
4. Beside the section heading, choose **Add content**. Add a description
   explaining the unit. Place a warning below the charts with the text
   `**Check coverage** before comparing this week with last week.`
5. Save the draft and choose **Preview as viewer**. Include 23–29 February
   in the period. Review the event descriptions and sharing choices, then
   publish. Confirm the result as a viewer. Try hiding the Platform series.

## Reading a chart

- Dated line, bar, stacked bar, heatmap and dual-axis charts support releases, incidents, maintenance and
  general notes. Hover a bucket, use the arrow keys on a focused chart or
  tap to pin the reading. Home and End select the extremes. Escape closes
  the reading. **Chart events** lists the full explanations in the visible
  window, including multiple events at one date.
- A single date marks one day. The last day of a range is inclusive. Use an
  hour from 0 to 23 to mark one hourly bucket instead of a whole day. Dates
  and hours follow the metric's local calendar. Weekly and monthly views
  place the event in the corresponding bucket. The dashboard query still
  uses its normal exclusive end date.
- Markers and shaded ranges have no labels over the data or series legend.
  Overlapping bands merge visually. Their explanations remain separate.
  Chart-wide events can still explain a period without observations.
- A named series must match its value exactly. Hiding or filtering it out
  also hides its events. A member can inspect the published design independently
  of the current filters. A filter is never a confidentiality boundary.

## Writing context

Each section accepts up to 12 items, including one description. The description
comes first. Text, information, warning and success blocks can go above or
below the charts. Move blocks within either position or edit the position
to move between them. The toolbar formats a selection and the live preview
shows the result. Each block accepts 4,000 characters.

| Formatting | Example |
| --- | --- |
| Heading | `## Release notes` |
| Emphasis | `**Important**` and `*provisional*` |
| Code | Use the Code button or wrap a term in backticks |
| List | Start each item on a new line with `- ` |

HTML, images and inline Markdown links display as text. Use the dedicated
link fields to choose another published dashboard in this project or an
HTTPS documentation URL. Avoid sensitive query parameters or access tokens.
A documentation link opens in another tab without sending a referrer.

Each dated chart accepts up to 32 annotations with a 160-character title
and a 600-character explanation. The designer asks before clearing events
when changing incompatible data bindings. Check the associated group and
date when reusing an existing chart.

## Publication and visibility

The external visibility checkbox applies to one item. Review it carefully.
External service readers may have access even when anonymous viewing is off.

| Reader | Visible context |
| --- | --- |
| Project editors and administrators | Draft, history and all published items |
| Signed-in project members with viewer access | All published items |
| Anonymous visitor | Only externally approved items on a shared project |
| Dataset-scoped viewer service | Only externally approved items on an authorized dashboard. Related dashboard IDs are omitted. |
| Authoring service | Can propose member-only explanations. Cannot read published context or approve sharing. |

**Publish** reports the number of items by audience. The dashboard's project
revision must match the audience confirmation. Saving a later draft leaves
the publication intact. **Publication history** compares the text, positions,
event details and visibility. Recover a prior publication as a new draft,
check its audience and publish explicitly. Removing an explanation does not
erase the historical record. The submitted text is absent from the audit
entry, which identifies the actor, action, dashboard and revision.

## REST and MCP

Use the [normal identity setup](access.md#rest-and-mcp-access). To read
context only, supply the published revision from the dashboard response.

- REST accepts `GET /api/v1/projects/{projectId}/dashboards/{id}/context?publication=4`.
- Client MCP accepts `get_dashboard_context` with `projectId`, `dashboardId`
  and integer `publication`. Use `list_dashboards` to locate the revision.
- A stale publication returns `stale_revision`. Refresh the dashboard and
  use its new revision. Both interfaces return visible sections, text and
  widget events. No measurements are fetched by the context endpoint.
- Anonymous readers receive the filtered design through the usual public
  dashboard routes. The separate context endpoint requires authentication.

For editing, get the current draft. Preserve the rest of the design, including
all identifiers. Here are example fields for a section and one of its existing
dated widgets. They are fragments for the corresponding objects.

```json
{
  "blocks": [
    {
      "kind": "warning",
      "placement": "below",
      "text": "**Check coverage** before comparing deliveries.",
      "public": false
    }
  ]
}
```

```json
{
  "annotations": [
    {
      "kind": "maintenance",
      "from": "2028-02-27",
      "through": "2028-02-29",
      "group": "Platform",
      "title": "Queue maintenance",
      "text": "Deliveries were paused during the upgrade.",
      "public": false
    }
  ]
}
```

Save the full design with `PUT /dashboards/{id}/draft` under the project API,
using the draft's quoted revision in `If-Match`. Publish via
`POST /dashboards/{id}/publish?audienceRevision={projectRevision}` with the
new draft revision in `If-Match`. Re-read both resources after a conflict.

[Author MCP](proposals.md) accepts optional `blocks` on each proposed page and
`annotations` on dated widgets. Omit external visibility and links. Reviewers
can edit both after adoption. Existing templates copy layout and metric
mappings without exporting project-specific narratives.
