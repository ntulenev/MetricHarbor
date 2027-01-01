# MetricHarbor roadmap to 4.0

[Stable release](release-3.4.md) · [3.3 release](release-3.3.md) · [Earlier roadmap](roadmap-3.0.md) · [Working agreements](implementation.md)

The goal is to take a team from an empty project to a reliable review across several projects. This is a delivery plan. The [release history](release-history.md) records what has shipped.

| Milestone | Outcome | Evidence |
| --- | --- | --- |
| 3.2 | Members can explain a saved report and trace a change to the exact reading. | Check published data, corrections, inaccessible links, chart controls, print and [Nerpa](nerpa.md). |
| 3.3 | A team can turn a file into a verified two-page dashboard. | Follow the same setup across two synthetic projects with different roles and units. |
| 3.4 | Reviewers can record a decision and track who will follow up. | A saved edition stays unchanged through assignment, correction and resolution. |
| 3.5 | Administrators can predict storage pressure and explain a recovery plan. | Reconcile the forecast with actual expiry dates and restore a private copy. |
| 3.6 | Team leads can check active project health. | Monthly windows, five-project visibility and private setup. |
| 3.7 | Service identities deliver through REST or MCP. | Receipt replay, review thresholds and operator recovery. |
| 3.8 | Teams can adopt a common definition set. | Conditional updates, conflict checks and private layout review. |
| 4.0 | Members can compare authorized projects without mixing incompatible measures. | Access removal, conflicting calendars and incompatible definitions are tested before promotion. |

## 3.3 · From a CSV file to a published dashboard

Build on the existing import, metric, publication and integration controls. Keep the advanced screens available and make the guided route optional.

| Phase | Branch | Deliverable and acceptance example |
| --- | --- | --- |
| 1 | `feature/project-setup` | Show a resumable checklist based on authorized project state. The administrator creates a dataset and an editor imports rows. A reload recognizes their progress. Readers never receive management tasks. |
| 2 | `feature/csv-dataset-draft` | Suggest column roles from a bounded sample. Keep identifiers like `001` as text. Require explicit review of timestamps, types and row keys. Use the existing validation flow to report bad rows without partial writes. |
| 3 | `feature/metric-preview-builder` | Connect a numeric field, aggregation, unit and preview. Distinguish zero, no observations and invalid input. Show why two rows of 12 and 8 give 20 for the selected store and date. |
| 4 | `feature/starter-dashboard` | Build an editable overview and detail draft from selected metric versions. Include a KPI, trend, breakdown, scoped filter and drill-down. Moving a chart preserves its binding. Readers see the previous layout until explicit publication. |
| 5 | `feature/verify-project-access` | Walk an administrator through separate reader and ingestion grants. Reproduce the same 20 through the portal, REST and Client MCP. Refuse reader writes. Revoke ingestion and verify that the reader still works. |

Check the handoff with one person who administers Engineering and reads Online Store. Importing the same batch twice must preserve the total. Correcting a single observation must affect only its own slice. Repeat the walkthrough after a reload and with a narrow screen. Never persist access tokens or raw CSV samples in the guide.

## 3.4 · Report follow-up

The [stable 3.4 release](release-3.4.md) covers these four phases. [Follow a saved reading](report-editions.md#follow-up-on-a-reading) from a decision to its resolution.

1. **Anchor a decision.** Identify the project, edition, widget and reading using stable identifiers. Record a separate reference to the original and its correction. Keep captured data immutable.
2. **Assign work.** Let authorized editors select an eligible member and a due date. Reuse an existing alert or quality issue for an operational problem. Record assignment, reassignment, closure and reopening with revisions and an actor.
3. **Review outstanding work.** Filter by owner, due date and report. Open the corresponding reading. Apply project membership and source visibility on every read, count, notification and write. Exclude private information from visitor links and service grants.
4. **Exercise lifecycle changes.** Test simultaneous updates, departed assignees, withdrawal, expiry and project archive. A withdrawn report must not remain readable through a follow-up. Record what happens to private notes on backup and restore.

## 3.5 · Retention and recovery

The [development review and capacity decision](retention-3.5.md) detail the four branches, functional checks and outstanding measurements.

1. **Capacity.** Extend the [existing forecast](report-editions.md#schedule-capacity-and-recovery) with the next constrained run, an explanation of what occupies slots and the effect of pausing a schedule. Keep the 200-edition limit during this work.
2. **Recovery coverage.** Show the last successful verification time, scope and omissions for each [backup](backups.md). A project package excludes editions. A full installation restore requires the matching keys and quarantine.
3. **Rehearsal.** Restore into an isolated destination, compare exact readings and confirm revoked access, paused schedules and disabled public links. Document the recovery point, elapsed time and operator steps. Never modify the source.
4. **Capacity decision.** Measure a full catalog and narrow searches before proposing a higher retention limit. Keep the [accepted machine baseline](capacity-diagnostics.md#accepted-local-baseline) and report any unmeasured workload explicitly.

## 4.0 · Project portfolios

Start with read-only comparisons. Reuse project membership, published metric versions and the existing definition of an observation. A portfolio grants no project access of its own.

| Stage | Required behavior | Refusal or recovery case |
| --- | --- | --- |
| 1. Authorized directory | Resolve the member’s visible projects before building labels, counts and filter options. | A hidden project contributes no name, identifier, error detail or count. Portal administration alone grants no metric access. |
| 2. Metric compatibility | Compare unit, grain, reporting zone, calendar, aggregation, filters and pinned versions. Show the definition behind each value. | A shared key such as `volume` may mean orders or releases. Keep incompatible readings separate and explain the mismatch. |
| 3. Reader workspace | Present per-project values with freshness, missing data and links to the source publication. Support keyboard navigation and narrow screens. | A missing reading stays missing. A revoked project disappears on the next authorized read, including reused links and saved selections. |
| 4. Combined results | Permit only explicitly compatible, disjoint populations. Recompute ratios from matching numerators and denominators. | Never sum percentages or average prepared percentiles. Suppress the combined result when coverage or comparability is uncertain. |
| 5. Release qualification | Verify multi-project isolation, concurrent changes, old links, migration and rollback. Preserve single-project UI, REST and MCP workflows. | With access to one of three projects, a member must see only that project. Revoke the last membership and verify an empty result without leaked metadata. |

Review the audience model and metric compatibility rules before enabling combined results. Sharing portfolios publicly, cross-project writes and new service permissions require separate decisions.

## Verification and release policy

Use one reviewable feature branch per phase and synthetic fixtures. Cover success and refusal cases in the owning layer. Run the default unit and integration regressions, record any additional checks and use only disposable test databases. Performance runs require an explicit request. When requested, compare up to 25 concurrent readers over three months and one exceptional two-year reader against the accepted baseline. Report data and rendered-chart time separately.

Keep GitHub Actions disabled while the repository is private. Stop local builds before merging. [Clean outputs](implementation.md#after-each-merge), remove only test resources created by the run, preserve backups and shared dependencies, and verify that the remote tag resolves to the intended merge.
