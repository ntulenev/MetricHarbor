# MetricHarbor 2.9.0-rc.1

The [dashboard context guide](dashboard-context.md) includes a synthetic
walkthrough, visibility rules and integration examples.

## Changes

- `feature/chart-annotations` adds point events and inclusive date ranges
  to time-based line and bar charts. Events follow the visible range and
  series. A separate list preserves the text when markers coincide.
- `feature/dashboard-content` adds section descriptions, formatted text
  and notices above or below the chart grid. Link choices are restricted to
  HTTPS documentation and other published dashboards in the same project.
- `feature/annotation-publishing` adds publication comparisons, revision
  audit entries, a context read through REST and MCP, and member-only
  explanations in assisted proposals. Sharing remains an editor decision.

## Upgrade and rollback

1. Stop writers and retain a consistent backup with the previous binaries
   and keys. See [deployment and recovery](deployment.md). The ledger
   remains at 024. A 2.8 installation needs no additional database migration.
   Upgrade older installations to the required ledger before starting the host.
2. Deploy matching browser assets and server binaries. Update any clients
   that rewrite full dashboard designs to preserve the new optional fields.
   Existing dashboards with no explanations keep their previous behavior.
3. Verify the version, read an existing publication and check the new
   [synthetic example](dashboard-context.md#try-it-with-the-sql-demo).
   Confirm member-only content stays out of anonymous and service responses.
4. For rollback, pause writes and isolate the installation. Prior binaries
   do not understand these new design fields and can discard them on edit.
   Retain the current snapshot before restoring the pre-upgrade backup and
   matching binaries. Reconcile later publications before reopening access.

## Local verification

The [routine checks](implementation.md#current-default) include 106 .NET tests,
78 client tests and three disposable integration workflows. They cover
validation, scope, revision conflicts, publication history, service and
anonymous filtering, and restart. Additional checks cover client type safety,
REST and MCP contracts, data changes and rollback.

Browser and accessibility checks, historical upgrade and recovery rehearsals,
deployment checks, independent site acceptance and performance testing remain
open. This release candidate has not been promoted to stable.
