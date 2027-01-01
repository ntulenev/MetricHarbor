# Dashboard proposals

An external MCP client can prepare a new dashboard using approved metric versions.
MetricHarbor does not call an AI provider. An editor reviews a live preview and
decides whether to create a draft. Only the ordinary designer can publish that draft.

## Give an assistant access

1. Load the [synthetic SQL demo](getting-started.md#load-the-demo-with-sql) in a disposable
   workspace or choose an existing project. As a project member, resolve the
   [project code](api.md#workspace-links) through `GET /api/v1/projects?slug=engineering`.
   Use the matching entry’s `id` as the project UUID. Substitute your own code
   when working outside the Engineering demo.
2. As a project administrator, open **Engineering → Integrations**. Create a
   **Dashboard author** grant for a separate subject such as `draft-helper`,
   select **Releases**, choose an expiry and select **Grant access**. Use
   `profile: "author"` when provisioning through the API. Existing grants are unchanged.
3. Configure the external client for Streamable HTTP at `<origin>/mcp/author`.
   Use that exact URL as the audience and send a service token with
   `kind=service` and the matching `sub`. Store it in the client's secret settings.
   On the local development stack only, request a token using
   `POST http://localhost:5090/fixture?sub=draft-helper&resource=mcp/author`.
   The read-only demo stack has no authoring endpoint.
4. Initialize the client and list tools. Call `list_authoring_metrics` with
   `projectId`. Optional `cursor` and `limit` page through the results.
   The grant covers published versions on selected datasets. Returned metadata
   includes names, keys, units, version numbers, aggregation, grain, time zone,
   dimension keys and whether a target exists. Choose the assistant with care.
   It can see those labels. The tools omit readings, raw rows, target values,
   other dashboards, membership and reviewer details.

## Try a design

Ask the assistant to show the release count, compare it with the preceding week
and break down daily deliveries by team. Here is the `proposal` argument for the
Engineering demo. The end date is exclusive.

```json
{
  "format": 1,
  "name": "Team trends",
  "from": "2028-02-23",
  "to": "2028-03-01",
  "pages": [
    {
      "name": "Overview",
      "section": "Activity",
      "widgets": [
        {
          "key": "volume",
          "version": 1,
          "title": "Delivery count",
          "type": "auto",
          "interval": "total",
          "calculation": "sum",
          "comparePrevious": true
        },
        {
          "key": "volume",
          "version": 1,
          "title": "Team deliveries",
          "type": "auto",
          "interval": "day",
          "groupBy": "team",
          "filter": "team"
        }
      ]
    }
  ]
}
```

Call `validate_dashboard_proposal` with `projectId` and `proposal`. Inspect the
resolved KPI and line chart. Validation creates no inbox item. To submit, pass
the same arguments and a freshly generated UUID in `requestId` to
`submit_dashboard_proposal`. An identical retry from the same grant returns
the existing state and layout, even after a decision. A different design needs
a new request ID. Reusing the key for different input returns `duplicate_key`.

Format 1 accepts up to five pages, one section per page and 16 widgets in total.
Omit both dates for the rolling 30-day view or supply a period of up to 731 days.
The `auto` choice uses a line for time series, a bar for grouped totals and a KPI
for a single total. Explicit choices include `table`. Optional `layout` coordinates
are zero-based on a 12-column grid. A KPI needs at least 3 by 3 cells and the other
views need 4 by 5. Manual rectangles reserve space before automatic placement.

Each binding specifies a metric key and version. An optional `calculation` checks
the existing aggregation. Use `filter` to offer an approved dimension control.
Raw predicates, fixed values, links, scripts, formulas, extra fields, unreadable
layouts and overlaps are outside the format. `showGoal` requires an existing
goal and `comparePrevious` applies to a single KPI. See the [tool schemas](mcp.json)
for the full list and [integration tests](../tests/proposals.mjs) for calls.

From 2.10, explicit choices include `stackedBar`, `heatmap` and `dualAxis`.
For a dual-axis proposal, supply the second published version as
`"rightAxis":{"key":"sales","version":1}` alongside the primary key and version.
Both must be available to the authoring grant. Each counts separately in review
readings, with the primary first. The pair occupies one layout rectangle.
See [choosing a chart](visualizations.md) for grouping, time and unit rules.

From 2.9, a proposal can include [chart events and text blocks](dashboard-context.md).
Use `annotations` on dated chart widgets and `blocks` on pages. Omit the
`public`, `dashboard` and `documentation` fields. Proposals cannot share text
externally or add links. Read the proposed text and check dates and group
names before adoption. An editor can change the audience in the resulting draft.

## Review and publish

1. As a project editor or administrator, open **Dashboards → Review proposals**.
   Inspect the service subject and request history. Select **Review and preview**.
2. Check the proposed additions, date range, pins, source changes, filters,
   chart samples and eventual audience. The preview uses current project readings.
   The external client receives none of them. A newer metric version never
   silently replaces a pin.
3. Choose **Revalidate** if sources or sharing changed. Reload the inbox if a
   different reviewer took over. If a pin is no longer published or the grant
   expired or was revoked, reject the request and arrange a new submission.
   **Reject** closes a proposal without creating a dashboard.
4. **Adopt as draft** requires the same reviewer, current editor access, the
   original active grant, unchanged evidence and the reviewed audience.
   Adoption leaves existing dashboards and sharing settings intact. A draft
   belongs to the project from this point onward.
5. Edit and save in the designer. **Publish** checks current permissions,
   revision, audience and bindings. Anonymous access, when already enabled,
   extends to the new publication. The inbox history shows the latest publisher.
   The database retains the publishing user for each published revision.

## Review API

Use a human API token and project-relative routes under
`/api/v1/projects/{projectId}`. Sending the current quoted proposal revision
in `If-Match` prevents two reviewers from applying different decisions.

| Operation | Effect |
| --- | --- |
| `GET /proposals?cursor=0&limit=12` | Lists private summaries with revision, submitter and decision history. |
| `POST /proposals/{id}/review` | Checks current bindings, samples readings and returns a new revision in `ETag`. |
| `PUT /proposals/{id}` | Accepts `{"action":"reject"}` or `{"action":"adopt","audienceRevision":4}` using `proposal.review.audience` from the preview. |

A missing required revision returns 428. A stale revision or changed evidence
returns 412. Refresh the inbox and preview again before retrying. For permission
errors, check project membership, expiry and the original grant ID.
