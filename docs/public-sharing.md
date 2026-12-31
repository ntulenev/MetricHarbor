# Move public links to 3.0

Before approval, inspect the catalog for both axes under **Review visitor access**.
The catalog and signed-out view use the same published projection. Check public dimensions,
fixed restrictions, dates, time zone, units and precision. **Preview CSV and reading**
loads one sample from the selected revision with the visitor's default dates. The preview
uses the download's headers and first row. The viewer can retrieve more rows and change
any unlocked dates and filters. **Preview filter choices** shows observed values for
the period you enter. Review these examples before granting access.

A 2.x address could expose every current and future dashboard and support free-form metric queries. A 3.0 address opens an explicit set of approved revisions. The observations stay live. The visitor can vary dates and linked filters, inspect the displayed data and export those results. Treat the allowed results, labels, annotations and documentation links as public information.

## Before cutover

1. Inventory shared projects, their administrators, published revisions, public bookmarks, embedded views and API consumers. Use the read-only sharing inventory in 2.16. Agree which dashboards should remain available. Record a responsible owner and a verification step for each consumer. Keep private details out of source control.
2. Replace general anonymous metric queries with approved dashboard widgets and their date and filter controls. Consumers that need arbitrary queries must authenticate and have the appropriate project permissions. See the [API migration examples](api.md#public-links). Keep the 2.x deployment in service if a required client cannot migrate.
3. Rehearse on an isolated copy. Capture a matching database backup, keys, settings and release image. Stop writers and scheduled work before the final backup. Block visitor traffic and set `Identity__AllowPublicViewing=false` before migrating. Avoid mixed-version replicas.

## Migration worksheet

Before upgrading, keep the 2.x inventory in a private operations workspace. Migration 030
retires the old addresses. The 3.0 inventory reflects the current installation and cannot
reconstruct historical sharing from the new switch. Include formerly shared projects,
retired dashboards and installations where public viewing is already disabled.

1. In 3.0, a project administrator opens **Project health → Report reviews → Public sharing
   inventory** on the isolated rehearsal copy. Select candidate revisions and choose
   **Download migration worksheet (CSV)**. The download checks current administrator access
   and publication revisions again. Refresh and review the selection if they changed.
   The preview and download leave approvals and links untouched.
2. Keep the CSV outside source control. It contains project and dashboard identifiers,
   names and current revisions. **Proposed inclusion** reflects the local checkboxes.
   **Missing from proposal** lists linked targets absent from the selection or inventory.
   Review both ends of each link. Record links require an authenticated alternative or retirement.
3. Treat each old route type as a prompt. Reconcile browser bookmarks, embeds, reverse-proxy
   routes, API calls and automation with operators and integration owners. Use authorized
   access records and configuration inventories. Anonymous callers and offline clients
   may be missing from the logs. Duplicate a row for each consumer and add missing cases.
   Retain the unknown-client row until its risk has an explicit owner and decision.
4. Fill in **Consumer**, **Owner**, **Decision** and **Replacement or retirement**. Choose
   a scoped replacement, authenticated access, retirement or a documented finding of no use.
   Use internal references in place of secret links, credentials and log contents.
5. Exercise the **Verification step** from the consumer's session. Record pass, failure or
   documented non-applicability under **Validation status** with the date, reviewer and
   **Evidence reference**. A pending row, failed replacement or unowned dependency keeps
   cutover open. Repeat for every affected project. The portal does not import the file.

Keep site approval and recovery records with the [3.0 acceptance checklist](acceptance-3.0.md).

## Upgrade and verify

1. Run the migration job before starting the new host. Migration 030 retires every legacy address, advances the affected project revisions and records `viewer.disable` under the migration actor. No approval is inferred. Confirm the application database role has its normal table privileges on `public_approvals`. Check readiness and the version.
2. Verify old links cannot load data, old public v1 requests return 410 and the legacy enable operation fails. Do not configure redirects. Review project memberships, permissions and signed-in dashboards.
3. Allow public viewing at installation level only when reviewers are ready. Keep external visitor traffic blocked during review. A project administrator opens **Members → Anonymous viewing**, chooses the desired current revisions, reviews the visitor layout and approves the complete set. The approval audit records each dashboard revision and approving user. The project remains private if no dashboard is approved.
4. Open the replacement link in a separate signed-out session. Check an allowed chart, choices, date controls, detail links and CSV. Confirm unapproved dashboards, records, member context and old URLs are unavailable. Verify an authenticated reader still has their usual access.
5. Reopen visitor traffic after approval. Distribute new addresses to the intended consumers and verify each one. The URL grants access to anyone who can reach the site and obtain it. Replacing a publication pauses visitor access to that dashboard until a project administrator approves the replacement. Use **Replace the current link** when changing audiences. **Disable anonymous viewing** immediately retires the address.

## Recovery

Close public routes and stop writes. Follow [recovery and rollback](deployment.md#recovery-and-rollback) with the matching image, database, keys and settings in isolation. Quarantine the restored database before opening access. The guarded script clears 3.0 approvals, retires addresses and revokes grants. Keep public access, schedules and outgoing notifications disabled. Reconcile later writes, membership changes and revocations before resuming service. A rollback to 2.x cannot enforce per-publication scopes. Keep installation-wide sharing off on that version until a new exposure review has been completed.
