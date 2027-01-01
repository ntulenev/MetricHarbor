# Architecture

One .NET 10 host serves local browser assets, REST and three stateless Streamable HTTP MCP endpoints. The server can host multiple projects without a deployment per project.

| Assembly | References | Responsibility |
| --- | --- | --- |
| Models | BCL | Domain aggregates, immutable values, typed refusals |
| Abstractions | Models | Application ports and storage contracts |
| Logic | Abstractions, Models | Use cases and resource authorization |
| Persistence | Abstractions, Models | Npgsql pool, transactions, SQL, schema history |
| Transport | Models | JSON input and scalar converters |
| MetricHarbor | All five libraries | Host composition, HTTP routes, identity and MCP SDK |
| Analyzers | Roslyn | Compiler-only checks for production and test projects |

## Commands

Each request opens a pooled connection inside the use case. Operations acquire a shared transaction advisory lock, then a project row lock. Global account changes acquire the exclusive advisory lock and visit projects in ID order. This favors predictable behavior during simultaneous role changes over maximum write throughput. Project writes take an exclusive row lock. Interactive dashboard reads use a repeatable-read snapshot. Service access retains grant checks.

Membership changes construct a new roster before touching storage. Blocking an administrator removes that assignment only when a replacement remains. Archiving revokes grants permanently and disables anonymous viewing. Restoration requires explicit new grants and a new decision about public access. Domain refusals carry a stable code and optional input position. The application stores rejected delivery receipts without partially applying the submitted observations. An exception during a database operation rolls back the transaction.

Interactive dashboard and metric queries read the caller's block status, project
archive flag and current membership in the same repeatable-read transaction as the
publication and data. A read scope carries only the authorized project, role, channel,
sharing address, visitor approvals and optional grant restrictions. No permissions are cached. Missing
registrations and projects without an administrator use the full aggregate checks.
For active member reads, the same lookup returns the account ID for private views and
favorites. Alert markers also use this snapshot. These reads can complete while a
writer holds the project row. The next request observes committed changes to access.
Management, writes, service grants and anonymous access keep their existing permission checks.

Non-global repeatable-read transactions send the shared advisory lock statement and
their first query in one ordered PostgreSQL batch. The lock remains in force through
commit or rollback. If the first operation is a command it takes the lock separately.
Global administration and ordinary writes still coordinate before starting the use case.

## Delivery quality

Quality rules use dataset calendar boundaries and elapsed grace hours. The server
checks deadlines on startup and once per minute. PostgreSQL transition tables
queue changed periods inside the observation transaction. Evaluation takes a
project write lock, applies domain decisions and commits the issue, timeline
and progress together. A failed transaction leaves work pending.

A dataset and rule revision can have only one issue per period. The project
lock serializes event creation before the feed cursor advances. The read path
filters lifecycle events by the current grant before paging and omits notes,
assignees, authors, receipts and observed values. See [delivery quality](quality.md).

## Data

Schema 020 derives exact UTC day counts and numeric sums from observation statement
transition tables. The empty field code holds the row count. The other entries count and
sum non-null numeric samples. A day with observations but no amount still appears with
a missing sum. An update contributes the new values and removes the previous values
inside the same transaction. Restoring a project inserts its observations and rebuilds
the derived rows. Full database dumps include the derived table.

The query adapter uses these totals for unfiltered, ungrouped UTC sum and row count
queries at day, week, month or total granularity. Other shapes use raw observations.
Both paths check publication, metric and dataset authorization before the query.
Turning off the in-process series cache leaves the database aggregates in place.

Project IDs participate in composite keys throughout the schema. Observation time is a relational UTC instant. A dimension tuple uses type and length framing in schema order. Additional fields are stored as typed JSONB values. The SQL aggregation adapter selects from a closed list of functions. It binds field names as values and computes calendar boundaries in the dataset zone. Number formatting takes place only in the browser.

A project administrator approves specific published dashboard revisions under the same row lock as membership. Each public read enters as a visitor with the viewer role. The address must have an approval matching a current publication. Projected layouts remove member content, record tables and links to unapproved dashboards. Visitor choices and results use the projected widgets and their restrictions. A cookie never elevates a visitor. The separate demo host uses its fixed sample reader and does not map these routes.

The authoring MCP endpoint checks a separate token audience and an explicit
dataset grant. Its catalog projects published versions without readings. Bounded
[proposals](proposals.md) stay in a private inbox keyed by project and request.
Preview and adoption take the project write lock. They resolve published pins
again and verify the original grant. Review records the user, audience revision,
source versions and observation timestamps. Adoption requires that same user
and matching evidence. It creates a new ordinary draft in the same transaction
as the decision. Publication and source switches retain the publisher per revision.

Chart annotations and section content belong to the immutable dashboard design.
The aggregate validates placement, dates, text and optional link shape. The
application verifies all related publication IDs in a single project query.
Dashboard reads remove member-only context before building public and
service responses, including the flattened widget list. Scoped readers also
lose related dashboard IDs. The [context endpoint](dashboard-context.md#rest-and-mcp)
uses that same projection and checks the published revision. Chart data and
series caches contain no editorial text.

Immutable dashboard revisions reference exact metric versions. The current draft and publication pointers move together on publish. Subsequent edits move only the draft pointer. Widget dependencies are materialized in the same transaction. The published calculation remains fixed while its observations remain live. A service viewer with restricted datasets sees only whole dashboards whose widgets all fall within the grant.

The browser uses checked ES modules, Lit templates with escaped text, ECharts and GridStack. The host builds the browser assets under obj and copies them into wwwroot. The entry page references app.css and app.js and preloads ui.js, shared with the deferred workspace tools. A published dashboard link loads only the selected directory entry and does not wait for the version label. Readable addresses resolve a project code through its visible directory, then use a paged list of publication names to select one dashboard. Project codes survive display name changes. Dashboard and page links reflect published names. Existing identifier bookmarks still resolve after a rename. Public viewer addresses remain independent of project codes. Daily, weekly and monthly charts draw one SVG trace per visible series, including grouped data. Category totals and hourly plots load chart-engine.js on demand. Only URLs with the matching build digest receive immutable caching. Each deployment starts the host with its own immutable output directory. At narrow widths the grid renders in vertical reading order without mutating saved positions.

[Advanced charts](visualizations.md) use the same series queries and a deferred SVG renderer.
One dual-axis widget expands into two ordered readings. The dashboard owns the shape,
identity, unit and time-zone constraints. Each reading passes the existing binding,
scope and query checks and occupies its own publication index entry. The second
reading stays inside the same tile in the design. Templates map both requirements.
The browser expands the same order before paging, verifies generations across
responses and joins values by bucket. Its legend and zoom state are local to the view.

## Project operations

Authenticated workspace writes hold the same project lock as ordinary commands. Interactive read-only queries use a repeatable-read snapshot. Service access still locks the relevant grant. Supply a new request to observe a later revocation. The domain validates recovery and delivery transitions against locked job facts before the final SQL checks. The domain role check excludes anonymous, demonstration and service scopes. An operation
is identified by project, user and request UUID. The request fingerprint and result commit together.
A different payload under that key is a conflict. An inspection reads the current state without
creating a receipt. A staged delivery uses a stable chunk identity and a separate staging table.
Applying it locks the original state, validates the schema and writes the observations and receipt
together. A source change advances the dependent metric and dashboard definitions in one transaction.

The [operator worker](backups.md) claims a time-limited job independently of the web host. Snapshot
creation reads a consistent PostgreSQL view. During recovery the worker authenticates the file,
streams it into a session-local staging table and validates references, field statistics and numeric
totals inside a transaction. Verification rolls that transaction back. Recovery rechecks permission,
revision and the source package before allowing a private project to commit. A crashed worker's
lease can be reclaimed. The web process never needs the storage key.

## Daily monitoring

A watch owns the policy and incident state for one project, metric and version.
The application service resolves pinned definitions, batches daily queries and
passes closed calendar days to the domain. Project write locks serialize operator
actions and scans. A revision protects against stale edits. A transition and its
history entry commit together. Published marker queries join the live dashboard
revision and return a small projection without private responder data.

Notification delivery reuses the event log. A worker leases an ordered group of
events inside a transaction, releases the project lock and sends the digest.
Only the matching lease and subscription revision may advance the cursor. An
expired lease allows replay. Receivers must tolerate duplicates. The host owns
route addresses and credentials. See [the operating guide](release-2.13.md).

## Report decisions

`ReportAnchor` uses the edition, widget and zero-based ordinal in the immutable
captured point array. Sorting, filtering and live results cannot move the anchor.
`ReportDecision` validates transitions and preserves the source and note across
revisions. `Decisions` serializes writes against project membership and publication
changes. `DecisionStore` appends each revision and filters the latest revision per
decision before counting or paging. History uses the same visibility predicate.
Only the decision identifier and action enter the ordinary audit log. Private
content stays out of reports, subscriptions, service grants and project packages.

## Running the host

The separate migrate command applies numbered scripts under a transaction advisory lock. Deploy the migrations before serving traffic. Readiness compares the schema version with the binary. Liveness does not open a database connection. See [host settings](deployment.md). The release tag displayed in navigation comes from the assembly informational version, set centrally in src/Directory.Build.props.
