# MetricHarbor roadmap to 2.0.0

**Proposed scope for review.** Start with editing existing projects and making changes reversible. Build the backup and comparison tools before allowing a data migration to replace a published source. The milestones below are planning targets. No 2.0 schema or runtime changes are part of the 1.1 release.

## What should become easier

| A team member needs to… | Current starting point in 1.1 | Proposed first useful improvement |
| --- | --- | --- |
| Correct a project name without losing bookmarks | The [project API](../src/MetricHarbor/Routing/HttpApi.cs) already accepts a revision-checked rename. The [registry](../client/portal.js) offers archive and restore. | A settings screen with preview, Save, Cancel and conflict recovery. Keep the same project ID and links. |
| Change a daily feed from store to channel reporting | Optional columns can be added. Incompatible changes require a separate dataset and republishing. | A guided migration with mapping, sample errors, a side-by-side comparison and an explicit cutover. |
| Recover one project after a bad load | Operators can restore the full database into isolation. Downloaded designer JSON contains a draft only. | Versioned project backups, selective recovery into a private copy and a comparison before promotion. |
| Find out why a chart is empty | History, audit and data editing are separate screens. | A chart-to-source link showing the selected period, effective filters, delivery age, coverage and first actionable issue. |
| Keep a shared dashboard up to date | The editor can save a draft and publish. Observations remain live. | Publication history, a readable change summary, reviewer preview and the ability to restore a previous definition as a new draft. |

### Recommended order

| Target | Main outcome | Depends on | Exit decision |
| --- | --- | --- | --- |
| 1.2 · Project settings | Edit a live project in the portal | Existing role, audit and revision contracts | A rename preserves dashboards, URLs, membership, integrations and receipt history. |
| 1.3 · Backups and recovery | Restore one project as a private copy | Settings, durable jobs and storage policy | A clean-room restore reconciles every object, with no inherited access. |
| 1.4 · Imports and migration | Move a populated source safely | Verified recovery point and reconciliation | A repeated or interrupted migration is safe and the previous publication remains usable. |
| 1.5 · Daily operations | Resolve failed deliveries, manage access and restore earlier dashboard definitions | Job history, version comparison and stable links | An editor can diagnose a correction, verify it and publish without operator SQL. |
| 2.0 candidates | Verify upgrades and deliberate compatibility changes | All preceding acceptance records | A production-shaped rehearsal and an operator-approved recovery drill pass. |

The same PostgreSQL-backed service can own this work initially. Use one durable job model for export, import, restore and validation. Each job needs a project, owner, operation, input revision, stable request ID, stage, attempt count, progress, timestamps and a safe result summary. Run short idempotent steps, with a lease that allows resumption after restart. Recheck permissions before reading private data, before a write and before download. Never hold a transaction open while transferring an archive.

## 1.2 · Edit an existing project

**First branch** `feature/project-settings`. Add Settings to an existing project and an Edit action in the portal registry. Use the existing name and revision API for the first slice. Portal administrators retain lifecycle authority. A local administrator may request a rename. Expanding direct rename authority is a separate access decision.

1. Show name, stable project ID, current address, status, administrators, access exposure, last successful import and last change. Keep API keys, dataset keys and public access controls separate from display labels.
2. Allow a new name, optional description, preferred dashboard, default landing page and reporting preferences. Treat time zone and grain in existing datasets as data contracts. A project preference must never silently reinterpret historical observations.
3. Preview a field-by-field difference. Save against the original revision. On a conflict keep both versions and offer Reload or Review changes. Prevent accidental loss on Back, project switching or sign-out. Archived projects show a read-only summary and a separate Restore action.
4. Offer address changes only after defining redirects, uniqueness and retirement. Retain the immutable project ID. Never reuse a retired anonymous URL or enable sharing through a rename.
5. Include an impact view for dataset, field and metric changes. Link to active drafts, publications and retained history. Allow display-label edits while keeping field IDs and machine codes stable.

**Acceptance.** Create two synthetic workspaces with the same metric key. Rename one while an editor has an open draft and another administrator saves a competing edit. Confirm one revision wins, the other editor can recover, every original link still opens the intended project, and the other workspace is unchanged. Check rejected viewer, writer and anonymous requests. Verify before and after labels in audit without logging raw observations.

## 1.3 · Project backups and recovery

**Branches** `feature/operation-jobs`, `feature/project-backups`, `feature/isolated-restore`. Prioritize a verified restore over scheduled export.

| Recovery option | Includes | Who controls it | Default recovery target |
| --- | --- | --- | --- |
| Published configuration | Definitions, layouts, filter bindings, version dependencies and a manifest | Project Admin | Private draft with no data or grants |
| Full project package | Configuration plus all selected observations, schema versions, receipts, publication history and a source audit reference | Explicitly authorized project backup operator | New private project with a verified active first administrator |
| Whole installation | PostgreSQL backup, deployment values, issuer records, keys and secret versions under separate controls | Installation operator | Disconnected database and matching release image |

- Capture one consistent snapshot. Record format version, source release and schema, original IDs, UTC cutoff, object counts, units, row counts per dataset, first and last observed time, reference aggregates and checksums. Specify exact decimal, null and time encoding. Stream bounded chunks and verify every chunk before promotion.
- Store backups outside application volumes. Encrypt using the installation's managed keys. Never export provider secrets, browser sessions, reusable service grants or active public addresses. Keep schedules, expiry, retention, quotas and restore permissions explicit. Record creation, download, expiry, verification and restore events. A project administrator must not acquire installation recovery powers.
- Restore first into an isolated copy. Validate the manifest and all dependencies, reserve a new address, remap IDs in dependency order and produce a mapping report. Preserve original IDs as provenance. Keep memberships as a review proposal, grants disabled and public viewing off. Do not copy the source's live idempotency namespace into a different project.
- Show a Backup center with last verified copy, last successful restore test, age, size, expiry, failures and the next scheduled run. Distinguish “backup created” from “restore verified”. Prevent deletion of the last verified recovery point without an explicit operator decision.

**Acceptance.** Restore the same package twice as independent copies. Compare exact sums, null groups, schema and dashboard versions, row counts, links and audit provenance. Refuse an incomplete, altered, oversized or unsupported package before promotion. Exercise cancellation, expired authorization, unavailable storage and a failed final commit. Confirm no partial project becomes visible and no old grant or public address works. Measure time to usable service and actual lost writes separately from database copy duration.

## 1.4 · Bring in data and migrate existing projects

**Branches** `feature/import-mapping`, `feature/migration-preview`, `feature/source-cutover`. Support three different workflows with shared validation.

| Workflow | Example | Safe default |
| --- | --- | --- |
| Recurring file delivery | Upload a weekly CSV of orders | Save mapping by schema version. Show inserts, matches, conflicts and rejected rows before submission. |
| Incompatible source change | Replace a daily store key with a store-and-channel key | Use a separate target dataset. Keep the original and switch references only after comparison. |
| Move a project between installations | Transfer dashboards and observations to another environment | Verify a portable project backup, restore privately, map users and issue fresh grants at the destination. |

### Migration wizard

1. **Inventory.** Select the source, target and cutoff. Identify schema history, metric versions, consumers, public exposure, dashboards, imports and any active writers. Link the last verified backup. Refuse ambiguous destination IDs.
2. **Mapping.** Preview the file with explicit encoding, delimiter, headings, date format, time zone, decimal separator and null policy. Map fields by identity where available. Require a clear rule for row keys, duplicate source keys, new required values, units and daylight-saving transitions. Accept no hidden default for an ambiguous timestamp. Preserve strings with leading zeroes.
3. **Dry run.** Validate the whole input, with samples for inspection. Report counts for new, changed, unchanged, rejected and conflicting records. Provide safe row and field diagnostics with a downloadable error report. A dry run must not reserve a batch ID, mutate widgets or write observations.
4. **Stage.** Load into an isolated version using bounded batches with deterministic retry identities. Checkpoint completed chunks. Display progress, pause, cancel, resume and a summary of remaining work. Track source and target revisions. Keep the published view serving the old dataset.
5. **Compare.** Reconcile counts, date coverage, sums, grouped totals, null and empty buckets, units, last observations, prepared metrics and widget samples across UI, REST and Client MCP. Report every difference. For changed grain or unit, show the transformation and expected variance explicitly.
6. **Cut over.** Resolve writes after the cutoff through a catch-up pass or an announced read-only window. Recheck ownership, audience, draft revisions and the verified backup. Apply new metric versions and publish the selected dashboards atomically or expose a resumable cutover with an explicit read barrier. Keep old data available throughout the rollback window.
7. **Recover.** Allow an authorized return to the previous publication and source binding. Reconcile any post-cutover writes before resuming the old writer. Restoring a dashboard definition alone cannot undo a data correction. Expire staging only after a recorded decision.

**Acceptance.** Use two projects with overlapping codes. Migrate one through a new required dimension. Simulate a duplicate key, a rejected row in a later chunk, process restart, simultaneous draft edit, writer revocation and an upload after cutoff. Verify no partial release or silent overwrite. Replay the same job without duplicate observations. On 29 February 2028 UTC use north 12 and 8 and south 5. Confirm 25, correct to 27 and restore 25 on each read surface. Include signed decimals, optional fields, DST boundaries and stale data.

## 1.5 · Daily work

| Priority | Workflow | Deliverable and useful proof |
| --- | --- | --- |
| First | Investigate stale data | Project health shows last delivery, last edit, actual coverage, expected schedule and the owner. Link a warning directly to the failed receipt and affected widgets. Detect missed deliveries even without page traffic. |
| First | Correct observations | Search by date, dimension and batch. Preview a bounded correction with before and after counts and dependency impact. Require a reason. Verify atomicity, conflict refusal and a reversible correction batch. |
| First | Recover a dashboard | Compare publications, restore a chosen version to a new draft and preview using current data. Recover an unsaved draft from a validated local copy. Preserve the current publication until approval. |
| First | Administer access | Add bulk role review, expiring grants, inactive members, recent use and public exposure to a single screen. Revoke with confirmation, audit and immediate verification through an existing SDK session. |
| Next | Share and return to a view | Favorites, saved periods and filters, stable page links, a reset action and a clear audience indicator. Recheck permissions on every open. Never put tokens or raw records in a URL. |
| Next | Explain and export | Show metric definition, unit, source and filter intersection alongside charts. Download only permitted values with exact numbers, time zone and provenance. Handle spreadsheet formula-like text safely. |
| Next | Start a similar project | Copy selected structure without observations, memberships, grants or public access. Validate remapped dependencies before publishing. |
| Later | More analysis options | Add narrowly defined ratios of sums, comparisons, thresholds and annotations after validating the edit and recovery flows. Avoid an unrestricted formula engine in this milestone. |

**Interaction standard.** Keep both harbour themes. Use one primary action per stage, persistent Back and Cancel, a review screen before a destructive step and plain descriptions of what will change. Show progress after refresh. Preserve filters and edits on conflicts. Include accessible error summaries, keyboard focus restoration, data tables, meaningful chart keys and mobile checks at 360, 390, 768 and 1440 pixels. Test magnification, narrow layouts, many dimensions and long labels.

## 2.0 release gates

1. **Compatibility.** Keep compatible improvements on 1.x. A major release should identify its specific incompatible contract, such as a new required package format or mandatory exact decimal representation. Publish migration notes, a deprecation window and tested v1 readers. If no break is necessary, reconsider the major bump.
2. **Storage and identity.** Exercise fresh install, populated upgrades from supported 1.x releases, rollback with a matching image, project restore and cross-install migration. Prove role isolation, revoked grant behavior and no public access after recovery. Keep external secrets outside packages.
3. **Performance.** Repeat the 3,288,000-row reference workload with ten browsers, eight widgets, imports and a simultaneous backup. Record cold and warm results separately. Measure p95, time to usable restore, peak disk, WAL, temporary space, queue delays and job resource consumption. Compare with the two-second and five-second reference windows before promising support.
4. **Operations.** Verify ingress, OIDC, TLS, backups and alert delivery on the target installation. Rehearse failure during every long-running operation. Agree restoration time, acceptable data loss, retention, storage cost and off-site recovery responsibility with an operator.
5. **Engineering.** Maintain typed identifiers, domain-owned rules, validated options, required loggers, XML documentation and analyzer controls. Add positive and negative domain tests, database race tests, consumer compatibility, exact read-back and browser accessibility scenarios. Update generic SQL examples and screenshots. Run three clean candidate cycles on Windows and Linux as appropriate, record artifacts and get release approval.

### Decisions before starting each milestone

| Decision | Suggested default | Review before |
| --- | --- | --- |
| Who can rename a project or change its address? | Portal administrator for lifecycle changes. Project administrators own day-to-day settings. Retain the immutable ID. | 1.2 |
| Who may export observations or restore a package? | A separately granted capability with audit. Viewer and anonymous access never include raw exports. | 1.3 |
| Where do backups live and how long are they retained? | Operator-managed encrypted off-volume storage. Start from the existing 24-hour recovery point and 60-minute recovery time planning figures. Measure a drill before committing. | 1.3 |
| May a restore overwrite a live project? | Restore privately as a new project first. Treat replacement as a separate reviewed migration. | 1.3 |
| Which sources are supported first? | UTF-8 CSV, current REST and Admin MCP inputs, plus versioned MetricHarbor packages. Keep transformation rules explicit. | 1.4 |
| Can cutover pause writers? | Start with a declared short write pause, reconciliation and a controlled resume. Add continuous catch-up only when required. | 1.4 |
| Is a breaking API change justified? | Keep v1 consumers working until a demonstrated change and migration path justify 2.0. | Candidate freeze |

**Suggested first review.** Walk through renaming Online Store, backing it up, changing its key structure and restoring a private copy. Use the same synthetic workspace through each milestone. Keep the [release changes](corrections.md), [API guide](api.md), [operations](operations.md) and [recovery procedure](deployment.md) as the current baseline.
