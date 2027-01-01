# MetricHarbor 3.0

## 3.0.1 maintenance

Published dashboard favorites sync to the signed-in account. When sync is unavailable,
the dashboard list shows browser-only favorites and offers **Retry sync**. Empty
dashboard and edition lists give guidance for the current role. If a reader loses
access to an edition, the dialog clears its contents and offers a return to the list.

The analyzer package supplies both release files, removing duplicate formatter inputs.
Cleanup checks for active local fixture processes before deleting build outputs.
Version 3.0.1 retains schema 030 and the 3.0.0 API. Upgrading from 3.0.0 preserves
approved visitor links, editions and staged imports.

## 3.0.0 major release

**Breaking change for anonymous viewers.** Migration 030 disables existing visitor
addresses. Public v1 reads return 410. Inventory consumers, preserve an isolated backup
and read the [sharing upgrade guide](public-sharing.md) before upgrading from 2.x.

For members, this release brings together [alerts](release-2.13.md), [saved views](live-views.md),
[report editions and recurring reviews](report-editions.md). Only approved, published
dashboard revisions are visible to visitors. Signed-in REST and MCP roles are unchanged.
The portal footer, session, version endpoint and Helm chart identify version 3.0.0.
See [upgrade and rollback](#upgrade-and-rollback) and [local verification](acceptance-3.0.md).

## Dashboard and deployment changes since RC.3

RC.4 sets the [accepted local baseline](capacity-diagnostics.md#accepted-local-baseline).
The schema remains at 030 for installations already on a 3.0 candidate. Keep the 2-second quarter and 5-second history targets for both data and plots.

- Open a published dashboard by bookmark and by name. A plain link can request readings
  once the publication and saved defaults are known. Check that unavailable, stale and
  shared selections cannot trigger a wider query. Open an edition to load the report tools.
- During an import, open the same dashboard with alert markers and personal views.
  Readers see a consistent snapshot. Verify that a committed revocation blocks the
  next request. Project writes and background evaluations retain their locks.
- The default application pool now holds at most 32 connections per process.
  Review [explicit overrides](deployment.md) when budgeting for backups and monitoring.
  The signed-in portal gets the same version tag from `GET /api/v1/me` as from `GET /version`.
- Compare document request, response and application timings for a slow navigation.
  For snapshots, the advisory timer includes time to receive the first result of a
  batch. See [operational metrics](operations.md) before comparing different builds.

## RC.3 changes since RC.2

| Workflow | What to check |
| --- | --- |
| [Report editions](report-editions.md) | Confirm applied filters, linked widgets and fixed dates before capture. The dialog offers to apply or discard pending changes. Reports and downloads carry calculation, grouping, calendar, target, reference and trend context. Gaps, missing groups, zero and withdrawn drafts have separate meanings. |
| Corrections | Captures reserve referenced originals while the corrections remain. Once the original expires or is withdrawn, an approved correction remains readable. A draft can no longer be published against the unavailable source. |
| [Scheduled reviews](report-editions.md#recurring-review-approvals) | Enabling a review requires the reviewed team view revision, published revision and schedule precondition. Update API clients before enabling jobs. Changed sources pause existing work. Reviewers can page through older drafts. Queue delay uses dispatch eligibility. |
| [API contracts](api.md) | Optional identifiers and keys accept null at the property. Use lowercase `filter.` and repeat the exact parameter name for alternatives. Ambiguous filter spellings return 422, including during report replay. |
| [Visitor approval](public-sharing.md) | Check both axes, public dimensions, local restrictions, default dates and the CSV sample before granting access. The sample uses the same columns and values as the visitor's download. |
| [Charts](visualizations.md) | Inspect stacked categories by period, including segments narrower than a pixel. Repeated colors have patterns. Availability marks 100% separately from its six-nines scale. Rings retain zero categories in the key. |
| Existing dashboards | Ratio-of-sums widgets in percentage stacks fall back to grouped bars. Select **Bar** before saving affected layouts. Reader preview uses the reader's canvas width. The mobile catalog keeps the search input visible. |

No database migration is required from RC.2. The public access change below applies when upgrading from 2.x.

## Changes from RC.1 to RC.2

| Workflow | What to check |
| --- | --- |
| [Saved views](live-views.md) | Back and Forward revalidate account, view and publication. An unavailable default pauses readings until the reader retries or explicitly opens published defaults. Management details load on demand. |
| Designer | A successful publish navigates to the new revision without asking to discard saved work. Unsaved edits still trigger a warning. |
| [Report editions](report-editions.md) | Creation returns 201 and a `Location` header. An identical retry returns 200. Both carry an ETag. Competing captures share the same 200-edition limit. A full project returns 409 with `report_capacity`. |
| Scheduled reviews | Check the projected capacity and supported widgets before scheduling. Editing a team view pauses its schedule. Deleting the view retires its schedule. The inbox separates captured coverage from current issues and alerts. |
| Reading and exporting | Compare captured and live readings by date and group. Corrections link back to the original. Downloads preserve exact values, selection, lineage and coverage notes. Legacy reports with unknown grouping use the captured publication where available. |
| [Charts](visualizations.md) | Empty categories, missing groups, zero totals and missing periods have distinct representations. Inspect rings with the keyboard, mouse or touch. Count axes use whole steps and longer date ranges include years. |
| [API contracts](api.md) | Visitor filter preview and protected resource discovery use independent response types. The integration suite validates the generated OpenAPI document and decodes live responses against the advertised schemas. |
| Operations | Administrators can export a migration worksheet. Workload measurements separate alert, review and report transactions. See [telemetry](operations.md) and the [upgrade matrix](predecessor.md). |

No schema change is required when moving from RC.1 to RC.2. The public access change below applies when upgrading from 2.x.

## What changes

A project administrator can approve up to 200 published dashboards for one visitor address. Open **Members → Anonymous viewing**, select revisions and choose **Review visitor access**. Inspect the pages, chart titles, restrictions, context and detail links. Expand **Preview filter choices** to check observed values for the selected range. A preview grants no access.

Approval replaces the complete list. The data remains live, including future observations and corrections. Publishing a new dashboard or replacing a layout requires explicit approval of that revision. Other approved dashboards remain available. Disable the address to withdraw everything or rotate it to invalidate the previous link.

| Consumer | Effect of upgrading |
| --- | --- |
| Visitor using an old URL | All earlier addresses stop working. Obtain a replacement from the project administrator. |
| Public API client | Public v1 GET requests return 410. Use the [public v2 routes](api.md#public-links) for approved layouts, pinned metadata, widget calculations and scoped choices. General metric queries require authentication. |
| Signed-in members and integrations | Published dashboard access, authenticated ingestion, REST and MCP continue under the existing permissions. Team views, reports, alerts and record details stay private. |
| Project administrator | The old enable operation returns 410. The emergency disable operation remains available. Audit events identify each approved revision and actor. |

CSV downloads use returned chart values. Data already downloaded cannot be revoked. A visitor can change permitted filters and dates. Use a summary page when underlying labels or small group sizes would disclose sensitive information.

## Earlier candidates included

- [2.13.0-rc.2](release-2.13.md) adds alert scope and evaluation dates, correction checks and independent loading of alert context.
- [2.14.0-rc.1](release-2.14.md) adds personal and team views, favorites, defaults and explicit repair after a publication changes.
- [2.15.0-rc.1](release-2.15.md) adds dated aggregate reports, corrections, approval, comparison and withdrawal. Read the [capture and retention limits](report-editions.md#limits-and-recovery) before selecting a page.
- [2.16.0-rc.1](release-2.16.md) adds recurring private drafts, member notifications and the read-only sharing inventory.

## Upgrade and rollback

1. Inventory clients before the upgrade. Use the private worksheet described in the [sharing guide](public-sharing.md). Keep incompatible clients on 2.x until they can migrate. Stop writers and scheduled work, block public traffic and back up the matching PostgreSQL database, keys, settings and image.
2. Run migrations in order through 030 with no older replicas serving requests. Check runtime privileges, readiness and `/version`. Keep visitor access disabled until the administrator reviews each project.
3. Approve only the required dashboards. Verify both allowed and denied reads before distributing replacement links. Follow the [cutover checklist](public-sharing.md#upgrade-and-verify).
4. To roll back, isolate and restore the complete matching installation. Use [quarantine](deployment.md#recovery-and-rollback), reconcile later writes and revocations, and review memberships, held reports and paused schedules. A 2.x application cannot enforce the 3.0 approval model. Keep public access off.

## Verification scope

Three clean cycles passed, each with 185 .NET tests, 188 client tests, 32 browser
scenarios and nine repeat checks on the published application. All three normalized
publish manifests matched. The [stable verification record](acceptance-3.0.md)
covers the original seven requirements,
21 earlier 2.x tags, a separate recovery of 3.0.0 and a disposable Kubernetes installation.
The release image now builds the browser bundle with the same compiler configuration as
the checkout. Run the [asset check](../build/verify-image.mjs) before installation.

**Local results for RC.4** · Type checking, 185 .NET tests, 188 client tests and the demo,
quality, report and proposal regressions passed. The full matrix recorded 2,620 timed opens. Of 28 populations,
23 met both goals, four missed at least one and one lacked sufficient overlap. The local
baseline is accepted with these qualifications. The release decision excludes human
acceptance. No second machine or independent site was tested.

**Local results for RC.3** · All 167 .NET tests, 173 client tests and 32 Chromium
regressions passed. The demo, quality, report, proposal, access and data workflows
passed against disposable databases. Client type checking and solution formatting
also passed. An initial browser run encountered a loopback port collision. After the
fixture began reserving its ports during database startup, the two affected workflows
passed together and the complete Chromium suite passed on rerun.

Use the Git tree at `v3.0.0` for repeatable local checks. The [quick suite](../build/quick.mjs)
combines the .NET and browser-independent client tests with demo, quality, report and
proposal regressions. Run the [access](../tests/access.mjs) and [data](../tests/data.mjs)
suites and the [Chromium regressions](../tests/e2e) against the same build.
These workflows use synthetic projects and disposable PostgreSQL databases.

The [report tests](../tests/reports.mjs) exercise creation and replay, retained identities,
approval, withdrawal and the contested final capacity slot. The [schedule tests](../tests/reviews.mjs)
exercise stale source revisions, dispatch dates, repeated approval and pagination through
101 drafts. The [visitor tests](../tests/public-access.mjs) compare projected and actual
catalogs and check live responses against the API schema. The [browser workflow](../tests/e2e/public-viewer.spec.js)
compares the CSV sample with a signed-out user's download.

Report creation retains the project write lock for consistent readings and quota enforcement.
[Operational measurements](operations.md) now separate render time from waiting. The scheduled-work diagnostic measures interference with readers. It does not establish a sustained report throughput limit.

The [verification record](acceptance-3.0.md) distinguishes local results from site-specific checks. The independent metadata startup experiment remains excluded pending measurement. See the [stable release criteria](roadmap-3.0.md#stable-release-decisions).
