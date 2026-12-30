# MetricHarbor 2.8.0-rc.1

The [assisted authoring guide](proposals.md) includes setup, an example for
the SQL demo, permission boundaries and the human review workflow.

## Changes

- `feature/dashboard-proposals` adds a versioned design format, automatic
  widget placement and the designer's layout and metric checks.
- `feature/authoring-grant` adds a separate service grant and MCP audience
  for catalog discovery, validation and idempotent submission. Existing
  ingestion, monitoring and reader grants retain their permissions.
- `feature/proposal-review` adds the editor inbox, live chart previews,
  source and audience checks, rejection, adoption and publication history.
  A proposal can only create a new draft after review.

## Upgrade and rollback

1. Stop writers and preserve the matching database backup, binaries, key
   material and package storage. Follow [deployment and recovery](deployment.md).
2. Run `dotnet MetricHarbor.dll migrate` with the migration identity.
   [Migration 024](../src/Persistence/Migrations/024_proposals.sql) adds
   the author profile, proposal inbox and publication attribution.
   No project receives a grant automatically.
3. Deploy matching portal assets and binaries. Verify `/version` and the
   protected resource metadata for `/mcp/author`. Register the new audience
   with the issuer only for installations that need assisted authoring.
4. Confirm a reader sees the existing publications. In a disposable project,
   validate and submit the example, preview it, adopt it and verify visibility
   before and after explicit publication. Check revocation with another request.
5. To roll back, stop writes and restore the pre-upgrade snapshot with its
   matching binaries and keys in isolation. Reconcile later decisions and
   publications before returning to service. Earlier binaries reject ledger 024.
   Preserve the full database to retain private review and publication history.

## Local verification

The [routine checks](implementation.md#current-default) covered 97 .NET tests,
72 client tests and three disposable integration workflows for the demo,
quality inbox and proposals. Additional checks covered client type safety,
REST and MCP contracts, data changes, rollback and restart.

Browser and accessibility checks, historical upgrade and recovery rehearsals,
cluster deployment, independent site acceptance and performance testing remain
open. No external model or live issuer was used. This is a release candidate.
