# HTTP and MCP contracts

## 1.1 reporting and access

Use point `exactValue` for decimal arithmetic and presentation in REST and MCP. It is the invariant decimal representation of the aggregate or null for a missing measure. The numeric `value` remains available for existing clients and plotting. Binary floating point clients can lose precision when reading it.

Series distinguish `pageFilters`, `localFilters` and `emptyIntersection`. Missing dimensions include omitted and explicit null values. Empty text is a separate group. The freshness flag uses dataset-wide delivery time, independent of the requested range. Manual changes advance `lastChangedAt` and preserve `lastImportedAt`. Earlier delivery timestamps retain their pre-upgrade meaning until a new delivery.

Project user lists return member IDs and names. Append `?id=UUID` for an exact active invitee lookup. The global directory requires portal administration. Project audit search accepts optional UTC dates `from` and `to` with an exclusive upper bound.

Publishing evaluates the default range of each widget before advancing the pointer. A calculation failure leaves the previous publication usable. A new draft or later data change can still have an individual widget error.

Use TLS with a trusted OIDC issuer outside the disposable development stack. REST accepts an access token with audience `{origin}/api`. A browser uses a server-side ticket and submits the value of `GET /api/v1/me`'s csrf field in X-CSRF for changes. Interactive identities use the issuer and subject pair, with display name as a label only. Machine tokens must carry the signed claim `kind=service` and a dedicated subject. Never give a service a human identity.

Browse [/openapi/v1.json](http://localhost:5080/openapi/v1.json) on the development host. Unless otherwise specified, resource paths below follow `/api/v1/projects/{projectId}`. Use UUIDs for identifiers. List endpoints accept a zero-based integer cursor and limit (default 50, maximum 200). Use the quoted ETag as If-Match for edits and publication. A stale write returns 412 and a missing precondition returns 428. Fetch the new state before trying again.

## Project access

Start with the [illustrated access guide](access.md#users-and-roles). A signed-in person registers through `GET /api/v1/me`. A portal administrator can list accounts with `GET /api/v1/users` and block or unblock a non-portal account with `PATCH /api/v1/users/{id}`, using the account revision and a body such as `{"blocked":true}`.

Use a Project Admin identity for member edits and enabling sharing. A Portal Admin may review the roster, disable sharing or hand over administration with `POST /administrators/{outgoing}/transfer/{replacement}` and an empty JSON object. The replacement must be active and cannot be the caller. Read the current project with `GET /api/v1/projects/{projectId}` before a change. Use its ETag as `If-Match` on each write and refresh it before another change.

| Method and project path | Behavior |
| --- | --- |
| `GET /users` and `GET /members` | Find an account ID and review existing assignments. |
| `PUT /members/{userId}` | Assign or replace a role with `{"role":"viewer"}`, `editor` or `admin`. |
| `DELETE /members/{userId}` | Remove membership while retaining at least one administrator. |
| `GET /public-approvals` | Read the project revision, address and current approved dashboard revisions. |
| `POST /public-approvals/preview` | Project a proposed selection as visitor layouts without changing access. |
| `GET /public-approvals/{id}/widgets/{widget}/choices/{field}` | As a project administrator, preview a linked filter's name and observed choices. Supply `publication`, `from` and `to`. Requires a current publication and grants no access. |
| `PUT /public-approvals` | Replace the full approved selection. Return the updated revision, address and approvals. |
| `PUT /anonymous-viewer` | Emergency withdrawal with `{"enabled":false}`. Legacy enable requests from administrators return 410. |

### Public links

Use a project administrator account. Read the current project revision from `GET /public-approvals` and the dashboard IDs and published revisions from `GET /dashboards`. Send the same body to the preview and approval endpoints with the project revision in `If-Match`. For example, to approve only revision 3 of one dashboard, use

```json
{"publications":[{"dashboard":"11111111-1111-4111-8111-111111111111","revision":3}],"rotate":false}
```

Check the projected pages in `preview`. A stale revision returns 412. Read fresh versions and review again. Use `"rotate":true` for a replacement address or `{"publications":[]}` to withdraw every approval. Every selection replaces the previous list. A newly published revision requires separate approval even on an already shared project. Publishing still requires the dashboard revision and `?audienceRevision={projectRevision}` when sharing is enabled.

Open `/?view=public#{publicAddress}/overview` using the returned address. Visitor GET requests use **`/public/v2/projects/{publicAddress}`**. The project root returns the address as its ID, project display name and viewer role. The following resources are scoped to approved current publications.

- `/dashboards` and `/dashboards/{id}` return visitor layouts.
- `/metrics?dashboard={id}` returns definitions pinned by visible widgets. Only grouping, linked and local dimensions are listed. Get choices through the widget route below.
- `/dashboards/{id}/pages/{page}/series` and `/dashboards/{id}/widgets/{widgetId}/data` return calculated results. CSV downloads use those results.
- `/dashboards/{id}/widgets/{widgetId}/choices/{field}` returns observed choices for a linked filter within widget restrictions.

For data, series and choices include the date range and current publication, for example `?from=2028-01-01&to=2028-04-01&publication=3`. Private, archived and unapproved resources are unavailable. Visitors cannot issue arbitrary metric queries, inspect records, access member content or use MCP. Signed-in APIs keep their own credentials.

Public v1 GET requests return 410. Follow the [migration guide](public-sharing.md) to replace project-wide links. `Identity__AllowPublicViewing=false` suspends all public reads. Disabling project sharing retires the address. Archiving also revokes service grants. Restoring a project leaves access off.

### Member views and review workflow

Use a signed-in project member for these operations. The visitor API does not expose them. The [OpenAPI document](openapi.json) lists request bodies, required query parameters and response codes.

| Task | Project routes |
| --- | --- |
| [Live views](live-views.md) | `GET /views?dashboard={id}` (add `&defaultsOnly=true` for personal defaults), `POST /views` and `GET`, `PUT` or `DELETE /views/{id}`. Favorites use `GET /views/favorites` and `POST /views/favorites?dashboard={id}&selected=true`. |
| [Report editions](report-editions.md) | List with `GET /editions?dashboard={id}&page={page}`. Capture with `POST /editions/{id}`. Expect 201 and `Location` for a new ID, 200 on an identical retry and `ETag` on both responses. Use `GET /editions/{id}` for the capture or add `?live=true` to compare. Apply `POST` to `/editions/{id}/publish` or `/editions/{id}/withdraw` with the current revision. |
| [Review calendar](release-2.16.md) | Editors and administrators read `GET /reviews`, `GET /reviews/capacity` and `GET /reviews/inbox`. Administrators configure `PUT /reviews/{view}` with the schedule revision, reviewed view revision and publication, then inspect `GET /sharing-inventory`. See [review approvals and pagination](report-editions.md#recurring-review-approvals). |
| Member notices | Opt in with `POST /reviews/notifications?enabled=true` and list with `GET /reviews/notifications`. Use `enabled=false` to unsubscribe. |

### Report follow-ups

Use the signed-in project routes under `/api/v1/projects/{projectId}` as an active
editor or administrator. [OpenAPI](openapi.json) describes the request bodies.

| Request | Behaviour |
| --- | --- |
| `POST /decisions` | Supply `edition`, `widget`, zero-based `point` in the saved `data.points`, `note` and an optional existing `issue` ID from the same dataset. Returns 201 with Location and ETag. |
| `GET /decisions` | Filter by `edition`, `owner`, `through` (inclusive date) and `closed`. Omit `closed` for both states. The response includes `items`, `total` and `nextCursor`. |
| `GET /decisions/{id}` | Read the latest revision and ETag. Load the referenced edition to resolve the exact row. |
| `GET /decisions/{id}/history` | Read revisions newest first. Both lists accept `limit` and `cursor`. |
| `PUT /decisions/{id}` | Send `If-Match` with the current quoted revision. Use `{"action":"assign","owner":"<user UUID>","due":"2028-03-05"}` or supply only `action` with `release`, `close` or `reopen`. |

An unassigned item has no due date. A due date filter excludes it. Send `through`
as `YYYY-MM-DD` and supply each filter or pagination parameter once. Missing revisions
return 428 and stale revisions return 412. A linked issue must be open or acknowledged
when the decision is saved. A resolved or retired issue returns 412 and leaves
existing links intact. Reload before editing again. A hidden
source disappears from the count and returns 404 for direct reads and changes.
The [review workflow](report-editions.md#follow-up-on-a-reading) describes retention.

### Service grants

Only a project administrator can create a grant through `POST /integrations`. Replace the placeholder with a real dataset ID and use a future UTC expiry.

```json
{
  "subject": "sample-reader",
  "profile": "viewer",
  "datasets": ["<datasetId>"],
  "expires": "2030-01-01T12:00:00Z"
}
```

### Workspace links

The portal uses paths such as `/sales` and `/sales/reports/monthly`. Use `GET /api/v1/projects?slug=sales` to resolve an exact visible project code. For reserved codes such as `login`, the portal uses `/projects/login`. The project endpoint `GET /dashboards/names` returns the identifiers and names of accessible publications in dashboard ID order. It supports the usual cursor and limit. Identifiers remain the stable references for automation. A dashboard or page rename can change its human-readable path. Duplicate titles receive a distinguishing suffix.

### Published dashboard context

Use `GET /dashboards/{id}/context?publication={revision}` for visible explanations.
Read the revision from the published dashboard. A stale revision returns 412.
Save `sections[].blocks` and `widgets[].annotations` as part of the full
dashboard design through `PUT /dashboards/{id}/draft`. Send the reviewed
`audienceRevision` on publication. Existing clients must preserve optional
fields during edits. The [context guide](dashboard-context.md#rest-and-mcp)
covers date semantics, filtering and safe link rules.

### Service profiles

Choose `author` for [dashboard proposals](proposals.md). The service can only
operate through `/mcp/author`. For editors and administrators, `GET /proposals`
returns a private project page. `POST /proposals/{id}/review` and
`PUT /proposals/{id}` require the proposal revision in `If-Match`.
Review refreshes the preview and advances that revision. Decisions use
`{"action":"reject"}` or `{"action":"adopt","audienceRevision":4}` with the
current reviewed audience. Publication follows the ordinary dashboard route.

Choose `monitor` for [dataset-scoped quality events](quality.md#connect-an-external-notifier). The monitor profile reads only delivery changes through REST. Choose `writer` for ingestion. Use `GET /integrations` to find the grant ID and revision. Send `POST /integrations/{id}/revoke` with that grant's quoted revision in `If-Match`. See [the working REST and MCP example](../examples/local-access.mjs) and [setup instructions](access.md#rest-and-mcp-access) for the corresponding service tokens.

To rotate access, issue a separate subject with the same minimum datasets and a short expiry. Verify its audience, schema and read or validation call. Switch the client, revoke the prior grant, check that its established connection is refused and disable the old provider credentials. Inspect the author, last use, expiry and revision at `GET /integrations/{id}`.

## Advanced charts

Use `stackedBar` or `heatmap` with `groupBy` and a dated interval. Stacks accept
`sum` and `countRows`. For `dualAxis`, leave off the grouping, detail link and
target. Supply the primary metric as usual and add a second binding to the widget.

```json
{
  "rightAxis": {
    "id": "00000000-0000-4000-8000-000000000003",
    "metricId": "00000000-0000-4000-8000-000000000004",
    "metricVersion": 1
  }
}
```

Generate a fresh reading ID when creating or copying a chart. The two metric
IDs and units must differ. Reporting zones must match. A shared dimension
filter must be valid on both versions. Dashboard audience and dataset grants
apply to both. The page response uses the widget ID for the left reading and
`rightAxis.id` for the right. Either ID also works with the widget data route
and `get_widget_data` on MCP. Join by date and preserve missing values.
[Proposal inputs](proposals.md#try-a-design) use keys instead of IDs.

## Preview and publication

Editors can POST a calculation to `/metrics/preview?from=2028-02-29&to=2028-03-01` or a proposed design to `/dashboards/{id}/widgets/{widgetId}/preview` with that range and the draft If-Match header. Neither operation persists a definition. Published widget requests may pass `publication={revision}` to detect a changed layout and reload the page. Search audit history on the server with `/audit?search=publish&cursor=0&limit=25`.

## Stable clients

Review [OpenAPI](openapi.json) and the [nine tool input schemas](mcp.json). CI compares both to live discovery. Regenerate deliberately with `UPDATE_CONTRACTS=1 node tests/data.mjs` after building. Readers receive the published reporting fields only. Editors see the ingestion schema in the REST catalog. A reader defaults to the newest visible published version, even if a newer draft exists. Pin a version to keep a calculation stable. Viewer dashboards with any inaccessible source are hidden as a whole. Store author and actor identifiers as opaque strings.

Within v1 consumers must tolerate added response fields and new tools. Do not remove fields, change types, narrow accepted requests or reassign stable codes without a major version and migration instructions. Page using cursor and limit until a short page. Creation returns 201, Location and ETag. Send a single quoted revision in If-Match. Legacy positive bare revisions also work.

## Delivery

See [agent deliveries](team-operations.md#agent-deliveries) for row diagnostics, retry
rules and the HTTP 409 `review_required` response for large automated corrections.

Define a dataset with time grain instant and calendar UTC. Add a required text row key `store` and a required number `count`. Time is always a separate key component named `observedAt` in UTC. POST the following body first to `/datasets/{id}/imports/validate`, then to `/datasets/{id}/imports`.

```json
{
  "batchId": "c637b416-f5ad-40d0-b721-a17ca144ca21",
  "schemaVersion": 1,
  "mode": "upsert",
  "rows": [
    {"observedAt":"2028-02-29T08:00:00Z","store":"north","count":12},
    {"observedAt":"2028-02-29T18:00:00Z","store":"north","count":8}
  ]
}
```

A successful first submission returns accepted with inserted 2, updated 0 and rejected 0. Repeat with the same typed payload to retrieve the original receipt. Row order is significant. Equivalent UTC fractional spellings match for new deliveries. Replay older receipts with the original timestamp spelling. Validation of an identical accepted request returns `valid` with the recorded counts and `validationBasis: "receipt"`. A preview of an unsent batch returns `validationBasis: "forecast"`. Both REST and MCP validation include `currentSchemaVersion`. Compare it with the requested `schemaVersion`. The receipt reflects the original submission even after corrections or a schema change. A rejected request repeats its original refusal. Changing content for a submitted ID returns `batch_conflict`. Validation cannot overwrite a receipt. Use a new batch ID for a correction. Append refuses existing observation keys. Validation does not reserve a batch ID. A delivery is bounded by 1,000 observations and a 2 MiB request. Expected invalid types report `invalid_field_type` with a one-based row and field. A failed delivery leaves all observations unchanged.

Use the exact envelope fields shown above. REST defaults to `upsert` only when
`mode` is omitted. Unknown envelope fields, missing schema versions and versions
below 1 fail with `invalid_request` before receipt creation. For a new batch, a positive version
that differs from the current schema returns `schema_conflict`. MCP provides
upserts only. Check preview counts against the intended operation before writing.

New REST and MCP upserts report `inserted`, `updated` and `unchanged`. When calculating change counts, an omitted optional field and an explicit
null are equivalent. Empty text and clearing a previously present value remain
changes. Reuse an ID only with the original payload, including the original
presence of optional fields. An identical key and payload leaves the observation revision and upload freshness intact. A writer
may change up to 25 existing rows in one request. The service rechecks the count when
applying the batch. See [agent delivery procedures](team-operations.md#agent-deliveries).

An administrator or editor can POST an array of 1–50 batch UUIDs to
`/datasets/{id}/imports/reconcile` within a project. The response includes
`receipts` for found IDs, `acceptedRows` and `distinctKeys`. Duplicate IDs count
once. Missing IDs have no receipt. Distinct counts require key evidence for
every accepted batch. Use `GET /datasets/{id}/imports?rejectedOnly=true`
to page through operator refusals. Receipts carry the submitted `schemaVersion`
when known. A historical file lacking reliable job counts has `inputCountKnown`
set to false and makes `acceptedRows` null. Distinct key counts for file
deliveries remain unavailable. For `begin-file` with a rejected `repair`
ID, send `reviewedSchema` equal to the current destination version only after
reviewing a changed or unknown original schema. The service stores a dataset-specific digest per accepted
key in new delivery records. These digests stay out of receipt and reconciliation
responses. Include this additional storage when sizing backups.

For manual POST or PATCH, use the flat row object as body and `?schemaVersion=1`. PATCH requires the original observation time and key values. Changing the key requires an explicit deletion and new observation. Add an optional field at `/datasets/{id}/schema-versions`. Use a new dataset for breaking schema changes.

## Numeric and time contract

Use finite JSON numbers with at most 15 significant digits, 15 integer places and 12 decimal places. Exponents are normalized before these checks. Insignificant trailing zeroes are allowed. Values beyond these limits are rejected before rounding. Review older datasets before upgrading if you used wider values. Existing values remain readable but new writes must fit. Aggregation uses PostgreSQL numeric arithmetic. Presentation rounds to the metric's precision. Last uses the latest instant, then the greatest canonical row key under C collation.

Supply UTC timestamps ending in Z with up to six fractional digits. Reporting days use the dataset time zone, weeks start on Monday and months on day one. A boundary bucket can start before the requested period. Only instants in the half-open period contribute. Repeated local hours combine. Missing hours and other gaps have no point and no connecting line. A null result appears as No value. A query returns at most 50,000 points, with at most 4,000 buckets and 50,000 expanded cells per chart. Narrow the date range or grouping when advised.

Use only the JSON body for POST to `/imports/validate` and `/imports`. Both reject query options with HTTP 400 before recording a receipt. Set `mode` to `append` or `upsert` explicitly. Omitting it selects upsert. For corrections, supply the whole row including any optional values to retain. For a dry run use only `/imports/validate` or MCP `validate_batch`. MCP supports upsert only. Check the live schema, row count and forecast changes with the delivery policy before submitting. Stop on any unexpected update. Supply UTC `observedAt` with a literal Z and either whole seconds or one to six fractional digits. An empty fractional separator is invalid.

The request limit is 2 MiB including the full JSON or MCP envelope. Send at most 1,000 observations in one batch. Only completed writes receive durable receipts. Invalid rows discovered during validation of a submitted batch produce a rejected receipt. Reuse an ID only for the identical typed payload. A correction or a changed schema needs a new ID.

## Published read

Published metric values and metric previews reject unknown query options and repeated singleton options.
Use `from`, `to`, optional `interval`, `groupBy` and dimension filters. Only published values accept `version`.
For a partial sum or conditional sum, `missingSummand: true` on a point means at least one included
row had no numeric value. REST and MCP keep the known subtotal. Check this flag before using it.
Older saved editions can lack this evidence. New incomplete captures require review.

Use a strictly increasing date range even for a fixed-period widget. Its saved
dates override a valid requested range. Each REST filter and MCP filter array
accepts at most 50 values before deduplication. Excess values return
`invalid_request`. For example, a widget accepts
`filter.store=north&filter.store=south`. To capture a report, find the linked
field UUID on the published widget and send
`filter.<field UUID>=north&filter.<field UUID>=south` in the URL.
Supply all capture options in the query and leave the body empty or send `{}`.
Other JSON bodies are rejected before reserving an edition ID.

Filter names use the lowercase prefix `filter.`. Repeat the same key with the exact
same casing for alternative values. Differently cased prefixes, empty keys and mixed
spellings of the same key return HTTP 422 before calculation or report capture.
This rule also covers widget, page, preview, report replay and visitor queries.
Use either a linked field ID or its exact key for a widget. A page accepts links
from the whole visible page, including readings outside a requested slice. Sending
both aliases for one field or an unknown field fails with HTTP 422. Unsupported
options such as `filters.store` fail with HTTP 400. A widget uses its pinned
interval, grouping and version. Send only dates, filters and the publication
revision on a published widget read.

Validation checks timestamp syntax even for an accepted batch ID. A fractional
point requires digits. An old accepted write remains replayable under its original
fingerprint. A validation refusal does not change the stored receipt.

Define `volume` as sum of count with unit orders and dimension store. Publish a dashboard using that metric. The path `/metrics/volume/values?from=2028-02-29&to=2028-03-01&interval=day&filter.store=north` returns 20 for the sample. The start is inclusive and the end exclusive, in the dataset's time zone. Use version to request an older published definition. The catalog offers sum, countRows, avg, min, max, last, prepared and [statistical calculations](analytics.md). A prepared value requires exactly one non-null value per group.

## Streamable HTTP

Use a distinct bearer token per resource. Each endpoint advertises protected-resource metadata at `/.well-known/oauth-protected-resource` followed by its path. The configured issuer publishes its own discovery metadata. Use the SDK initialize and tools/list calls to obtain the live input schemas.

| Endpoint and audience suffix | Tool | Required arguments beyond projectId |
| --- | --- | --- |
| /mcp/author | list_authoring_metrics | None |
| /mcp/author | validate_dashboard_proposal | proposal |
| /mcp/author | submit_dashboard_proposal | requestId, proposal |
| /mcp/admin | get_dataset_schema | datasetId |
| /mcp/admin | validate_batch, upsert_rows | datasetId, batchId, schemaVersion, rows |
| /mcp/admin | get_import_status | datasetId, batchId |
| /mcp/client | list_dashboards, list_metrics | None |
| /mcp/client | get_dashboard_context | dashboardId, publication |
| /mcp/client | describe_metric | metricKey |
| /mcp/client | query_metric | metricKey, from, to |
| /mcp/client | get_widget_data | dashboardId, widgetId, from, to |

Pass optional filters as an object, for example `{"store":"north"}` or
`{"store":["north","south"]}`. Each array accepts 1–50 strings. A single dimension
matches any selected value. Different dimensions must all match. REST accepts
repeated keys such as `filter.store=north&filter.store=south`. Client calls only see published definitions. For query_metric, optional interval, version and groupBy select grouping and definition. For upsert_rows omit mode. Tool results contain structuredContent and text. Domain refusals set isError and include a stable code, for example `{"code":"invalid_field_type","row":2,"field":"count"}`. Hidden projects and unassigned datasets return not_found. A wrong audience returns HTTP 401 before tool dispatch.

In development only, create a writer grant in Integrations for a new subject such as `loader`, pick the allowed datasets and set a future expiry. Issue the matching short-lived local token with `POST http://localhost:5090/fixture?sub=loader&resource=mcp/admin` from a local script. Issue a separate viewer identity for `mcp/client`. Revoke and disable the old provider credentials when rotating. See tests/tools.mjs for a complete SDK exchange.

## Project workflows in 2.0

Continue to use `/api/v1/projects/{projectId}`. Use the current account and project role.
Browser writes require the session CSRF header. The workspace commands reject service grants,
anonymous viewers and demonstration sessions. Existing ingestion and querying contracts are unchanged.

- Read `/settings` to obtain the project revision, preferences and permitted landing destinations.
  Send a PUT with the original quoted revision in If-Match and the name, description, zone and landing.
  A conflict returns 412. A local administrator's name proposal requires portal approval.
- Read `/workspace/health`, `/workspace/migration-panel`, `/workspace/access-review` or
  `/workspace/backups` for current status within a role.
- POST a JSON object to `/workspace/{action}/{requestId}` with a fresh UUID per logical operation.
  Reuse it for retries of the same input. Changed input under the same ID conflicts. Queries such as
  inspect and find-rows read the current state without reserving a request.
- [Workspace tests](../tests/workspace.mjs), [migration fixtures](../tests/migrate-source.mjs) and
  [daily operations](../tests/daily.mjs) show the payloads and expected responses. Package bytes,
  storage credentials and installation recovery remain outside the HTTP and MCP surfaces.

## Workspace operations

Read `GET /workspace/health` before changing delivery settings. For
`POST /workspace/expect/{requestId}`, include the previously read state, for example
`{"dataset":"<dataset UUID>","owner":"<new owner UUID>","hours":0,"expected":{"owner":"<old owner UUID>","hours":48}}`.
Use `owner_id` as the expected owner, omit it when unassigned, and send zero for a disabled timer.
Initial assignments may omit `expected`. Existing assignments require it (428).
If either value changed, 412 leaves both untouched. Reload, review and submit a new request.
Retry an uncertain response with the identical request ID and payload.

The OpenAPI document describes each route under `/api/v1/projects/{projectId}/workspace/`.
GET reads a panel. POST appends a UUID to the operation path. Reuse it with the same body after
a timeout. History, inspection and row searches are read-only and always reflect current data.
Supply numbers as JSON numbers. Echo review stamps and chunk digests exactly as received.
A service token, demo account or anonymous address cannot enter these operations.

| Action | Roles | Parameters (optional marked ?) | Result |
| --- | --- | --- | --- |
| GET access-review | admin | — | members:list grants:list |
| GET health | admin editor | offset?:int | datasets:list owners:list changes:list more:bool |
| GET backups | admin portal | — | jobs:list operators:ids canBackup:bool schedule:optional latest:optional restored:time |
| GET migration-panel | admin editor | dataset?:id impact?:int offset?:int | jobs:list templates:list writers:int verified:maybeId impact:list grants:list more:bool moreImpact:bool |
| POST grant-backup | portal | id:id | account:id |
| POST revoke-backup | portal | id:id | account:id |
| POST configuration | admin | dashboard?:id | id:id |
| POST backup | admin | — | id:id |
| POST schedule | admin | days:int | days:int |
| POST cancel | admin | id:id | id:id |
| POST verify | admin | id:id | id:id |
| POST retry | admin | id:id | id:id |
| POST expire | admin | id:id | id:id |
| POST recover | admin | id:id slug:text name:text | id:id |
| POST history | admin editor | dashboard:id before?:int | items:list |
| POST revoke-selected | admin | grants:grants | revoked:int |
| POST expect | admin | dataset:id owner?:id hours:int (0 disables only the timer and preserves the owner if omitted) | id:id |
| POST label-field | admin | dataset:id field:id revision:int label:text | id:id field:id previous:text label:text |
| POST find-rows | admin editor | dataset:id row?:id batch?:id cursor?:id term?:text dimension?:text date?:text offset?:int | rows:list stamp:stamp |
| POST correct | admin editor | dataset:id field:text changes:changes reason:text stamp:stamp | id:id count:int reason:text |
| POST undo | admin editor | dataset:id correction:id reason:text | id:id count:int reason:text |
| POST inspect | admin editor | target:id schema:int rows:list collect?:bool | inserted:int changed:int unchanged:int stamp:stamp chunk:text or errors:list |
| POST stage | admin editor | target:id schema:int rows:list job:id | loaded:int |
| POST template | admin editor | target:id schema:int mapping:object | id:id |
| POST begin-file | admin editor | target:id schema:int count:int stamp:stamp file?:text chunks:hashes | id:id |
| POST begin-migration | admin | target:id schema:int source:id backup:id count:int stamp:stamp file?:text chunks:hashes | id:id |
| POST pause-upload | admin editor | job:id | id:id |
| POST resume-upload | admin editor | job:id | id:id |
| POST cancel-upload | admin editor | job:id | id:id |
| POST apply-file | admin editor | job:id | id:id inserted:int changed:int |
| POST compare | admin | job:id | source:report target:report differences:int |
| POST takeover | admin | job:id | id:id |
| POST abandon | admin | job:id | id:id |
| POST cutover | admin | job:id reason:text | id:id |
| POST rollback | admin | job:id reason:text | id:id |

Only designated administrators may run full backups, recover their contents or schedule them.
A migration owner needs administration rights and a matching verified recovery point.
An unauthorized operation returns 403, missing resources 404, incompatible state or a
different retry body 409, stale revisions 412 and invalid observation values 422. Correct
the cause and obtain a fresh preview before resubmitting a stale request with a new UUID.

## Paging and retry boundaries

The public and signed-in series routes require the first included date, the first excluded date and
the published revision. Repeat the exact `filter.<field>` name for alternatives. Count each dual-axis widget as two consecutive readings, left then right. For a page over 16 readings, send
`start=0`, then advance by 16 in stored section order. Request the same revision each time. Reload on
412. For the metric list, `dashboard` restricts the result to versions referenced by that publication.

Use `offset` in steps of 25 for delivery and correction history and 50 for recovery history.
The latter also pins active operations and the latest verified package. Use `impact` independently
for 25 bindings and 25 integration scopes. A 26th integration is the next-page signal. Only admins
receive integration names. For row search, send the last displayed row ID as `cursor`. Row 101 is
a continuation hint. UTC dates use a half-open interval.

Inspect accepts 1–1,000 records. Set `collect` to true for one issue per invalid record in a single
reply, indexed from one within the request. The default retains first-error HTTP responses. The maximum
file plan is 600,000 rows. Requests still have a 2 MiB limit. Only durable commands reserve retry IDs.

## Consistent dashboard reads

A series includes opaque `sourceToken` and `generation` strings. Within a page load,
compare the generation of readings sharing a source token across every window.
If they differ, discard the combined result. The portal retries the entire page once.
A repeated change offers a manual refresh. Tokens are for equality only and grant no access.
Each individual HTTP response uses its own snapshot. Publication revisions pin the layout.
A prepared metric with incompatible grouping still returns 422. The portal can split a
16-reading request to identify that chart and retain other widgets.
