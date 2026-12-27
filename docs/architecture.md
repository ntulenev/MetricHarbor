# Architecture

One .NET 10 host serves local browser assets, REST and two stateless Streamable HTTP MCP endpoints. The server can host multiple projects without a deployment per project.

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

Each request opens a pooled connection inside the use case. Operations acquire a shared transaction advisory lock, then a project row lock. Global account changes acquire the exclusive advisory lock and visit projects in ID order. This favors predictable behavior during simultaneous role changes over maximum write throughput. Project writes take an exclusive row lock. Reads take a shared one. Within a project a long import can delay a reader. Benchmark that tradeoff before increasing the batch limit.

Membership changes construct a new roster before touching storage. Blocking an administrator removes that assignment only when a replacement remains. Archiving revokes grants permanently. Restoration requires explicit new grants. Domain refusals carry a stable code and optional input position. The application stores rejected delivery receipts without partially applying the submitted observations. An exception during a database operation rolls back the transaction.

## Data

Project IDs participate in composite keys throughout the schema. Observation time is a relational UTC instant. A dimension tuple uses type and length framing in schema order. Additional fields are stored as typed JSONB values. The SQL aggregation adapter selects from a closed list of functions. It binds field names as values and computes calendar boundaries in the dataset zone. Number formatting takes place only in the browser.

Immutable dashboard revisions reference exact metric versions. The current draft and publication pointers move together on publish. Subsequent edits move only the draft pointer. Widget dependencies are materialized in the same transaction. The published calculation remains fixed while its observations remain live. A service viewer with restricted datasets sees only whole dashboards whose widgets all fall within the grant.

The browser uses checked ES modules, Lit templates with escaped text, ECharts and GridStack. Fixed output filenames are rebuilt in the host obj directory. Only the three explicitly declared files are copied to the output, so no obsolete chunks are published. At narrow widths the grid is rendered in vertical reading order without mutating saved positions.

## Running the host

The separate migrate command applies numbered scripts under a transaction advisory lock. Deploy the migrations before serving traffic. Readiness compares the schema version with the binary. Liveness does not open a database connection. See [host settings](deployment.md). The release tag displayed in navigation comes from the assembly informational version, set centrally in src/Directory.Build.props.
