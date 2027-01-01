# MetricHarbor roadmap to 3.0.0

**Candidate status** · Latest stable [2.12.1](release-2.12.md) · Current candidate [3.0.0-rc.4](release-3.0.md)

The five candidate milestones below are implemented for review. The [public link migration](public-sharing.md) applies to 3.0. The independent startup experiment is excluded pending measurement. The [RC.4 local baseline](capacity-diagnostics.md#accepted-local-baseline) is accepted for promotion. Independent site and human acceptance are waived for 3.0. Complete the automated release checks on the final build.

**Goal** — A team can run a monthly review, explain what changed after a correction and publish only the dashboards it has approved for visitors.

At the start of this work a [saved view](daily.md) lived in one browser. A [filtered link](analytics.md#explore-a-published-page) carries its selections in the address and reads live values. The 2.x public link included every publication in a project, including future ones. These behaviors make three everyday questions difficult to answer.

| Reader question | Proposed answer | What changes over time |
| --- | --- | --- |
| Can I open the same review on another device? | A named **live view** stores the selection on the server. | Data changes with corrections. A relative period advances. |
| Why does today's number differ from the one we reviewed? | A dated **report edition** preserves the approved results. | The original stays fixed. A correction can produce a linked revision. |
| Can we show one dashboard to visitors and keep the rest private? | A **public link** opens only explicitly approved publications. | Observations stay live. New layouts and dashboards require approval. |

The **3.0 breaking change** retires automatic project-wide anonymous access. The earlier features can ship independently in 2.x. Approve the change only after reviewing affected links and rehearsing migration. If existing deployments need the current contract, keep the compatible releases and defer 3.0.

## Release sequence

| Phase | Proposed milestone | First review | Dependency |
| --- | --- | --- | --- |
| 1 | 2.13.0-rc.2 → 2.13.0 | Trust an alert and open its dashboard under the agreed workload | Finish the current candidate review |
| 2 | 2.14.0 | Reopen a named view on another device and share it with a teammate | Stable publication and permission checks |
| 3 | 2.15.0 | Reproduce an earlier total after a correction | Saved view and version checks |
| 4 | 2.16.0 | Prepare a monthly review automatically and inventory existing public links | Report editions and current alert worker behavior |
| 5 | 3.0.0-rc.4 → 3.0.0 | Publish one dashboard safely and upgrade an existing installation | Approved migration plan and release evidence |

**First decision** — Review the 2.13 alert flow and the unfinished startup work independently. If the startup experiment has no measurable benefit, drop it from the candidate. Keep the existing latency targets and record any outstanding misses.

## 1. Stabilize alerts and dashboard loading

1. **Establish the baseline** · `feature/2.13-performance-validation`. Review the local measurement changes against the tagged candidate. The interrupted run showed slower simultaneous opens than staggered opens. It did not establish the cause or complete the matrix. Regenerate the disposable seed when performance work resumes.
2. **Measure the startup change** · `feature/2.13-published-startup`. Compare the tagged candidate with a build that changes only the dashboard metadata reads. Use the same harness, data and machine. Separate browser scheduling, first request, server and database time, response size and chart rendering. A failed alert read must leave authorized readings usable and indicate that alert status is unavailable. A failed permission check must block the read.
3. **Check incident behavior** · `feature/2.13-alert-readiness`. Exercise missing days, measured zero, corrections, restart, duplicate delivery, quiet hours, subscription disablement and access removal. Show the last evaluated day and distinguish an all-group alert from the selected chart filters.

**Accept when** a reader can explain why an alert appears on a filtered chart, an editor can acknowledge an incident and observe its recovery, and anonymous users receive no private incident details. Record the capacity decision and rehearse upgrade from 2.12.1 before stable promotion.

## 2. Save and share live views

- `feature/2.14-personal-views` — Add **My views** with save, rename, duplicate, delete and a per-page default. Offer an explicit import for browser-local selections. Leave private comparisons and notes local.
- `feature/2.14-team-views` — Let editors and administrators publish named views to project members. Readers can save personal copies. Store stable page and field references, fixed dates or a relative period, and validated selections. Use an opaque identifier in the link. Opening a link always requires current access.
- `feature/2.14-view-repair` — Preview the effect of republication. If a field disappears or a choice becomes invalid, stop and identify what needs repair. Never silently drop a restriction. Preserve existing signed-in bookmarks and support explicit revocation of shared views.

**Accept when** two members on different devices open the same filtered quarter, a private copy survives edits to the team view, and a removed member loses access on the next request. Verify the same behavior on sign-in redirect, Back and export.

## 3. Preserve a review as a dated report

- `feature/2.15-report-editions` — Start with one published page. Capture its layout revision, pinned metrics, resolved period, time zone, filters, exact results, units, gaps and freshness in one consistent read. Store only approved display data. Exclude raw records, private notes and incident history. Refuse an unsupported widget or oversized report before saving a partial edition.
- `feature/2.15-edition-review` — Editors prepare an edition, preview the reader experience and publish explicitly. Show **As reviewed** and **Live now** with the same resolved dates. Identify a definition change before comparing values. Offer an accessible table and CSV for each state. Label the source and capture time.
- `feature/2.15-edition-lifecycle` — Require project membership and current access to the source publication. Restrict editions when access is withdrawn or the source retires. Add linked revisions, withdrawal, audit, retention and storage limits. Define expiry and restoration behavior before enabling scheduled capture.

**Accept when** a synthetic report shows 12 + 8 = 20. Correct the second reading to 10. The live view shows 22, the original edition and its CSV still show 20, and a new edition shows 22 with a link to the original. A repeated submission creates no duplicate edition. An unavailable reading remains distinct from zero.

## 4. Prepare recurring reviews and the public access transition

- `feature/2.16-review-schedules` — Let administrators schedule a weekly or monthly **draft** from a team view. Resolve completed periods in the reporting zone. Preview the next two runs. Give each schedule and period a unique job, bound retries and show skipped or failed runs. Pause on incompatible publication changes or lost permissions.
- `feature/2.16-review-inbox` — Show drafts awaiting review, missing deliveries and relevant alerts in one editor queue. Link to the existing quality and alert centers. Keep incomplete periods visible. Require explicit approval and a reason to publish incomplete results. Notify opted-in members in the portal after approval.
- `feature/2.16-sharing-inventory` — Produce a read-only inventory of enabled projects, published dashboards, public routes, cross-page links, metric queries and consumers requiring migration. Provide a dry run and an administrator decision for each affected project. Keep existing 2.x behavior through this release.

**Accept when** a restart at month end produces one draft, a late delivery is evident, approval creates one reader-visible edition, and revocation prevents later access. The migration preview must leave all existing links unchanged.

## 5. Introduce explicit public dashboard approval

1. **Define the boundary** · `feature/3.0-public-approvals`. Keep the installation switch and project administrator controls. Allow approval of one dashboard or a reviewed list of current publications. Preview the anonymous result, including eligible widgets, choices, exports and detail links. Record the approving actor and publication revision. A concurrent change invalidates approval.
2. **Enforce it everywhere** · `feature/3.0-public-reads`. Scope discovery, data, filters, drill-downs and CSV to approved publications and their effective restrictions. Exclude general metric queries, record access, team views, editions and private alerts. Pause public access to a replaced publication until its new revision is approved. Permit immediate withdrawal and link rotation. Preserve authenticated data and ingestion APIs and all three MCP contracts.
3. **Migrate deliberately** · `feature/3.0-sharing-upgrade`. Document replacements for the project-wide anonymous switch, old visitor URLs and public v1 endpoints. Require administrators to review scope, distribute replacement links and verify consumers. Unapproved projects remain private. Retire old addresses at cutover. Provide a clear refusal for legacy API clients. Never redirect an old link to a broader audience.
4. **Rehearse release and rollback** · `feature/3.0-release-readiness`. Upgrade populated synthetic installations from 2.12.1 through the documented intermediate versions and from the last stable 2.x release. Verify publications, saved views, editions, schedules, grants and backups. Restore matching database, keys, settings and image in isolation. Keep sharing and outgoing notifications disabled until reviewed. Reconcile writes and revocations before reopening.

**Accept when** a project publishes **Summary** and **Operations**, approves only **Summary**, then adds **Planning**. A visitor can read Summary and its allowed values. Neither the other dashboards nor their filter choices are discoverable through navigation, guessed URLs, exports or cached reads. Revoking the link blocks the next request. Signed-in readers retain their project permissions.

### Compatibility decisions before the first 3.0 candidate

| Existing behavior | Proposed transition | Decision owner |
| --- | --- | --- |
| Signed-in dashboard bookmarks and browser-local views | Preserve working links and offer an optional import. Explain stale selections. | Reader |
| Project-wide visitor address and public v1 clients | Preview approved dashboards, test replacement links and record affected clients before cutover. Keep the installation on 2.x if consumers cannot migrate. | Project administrator and operator |
| `PUT /anonymous-viewer` enables project-wide access | Publish a versioned approval API and migration examples. Preserve the emergency disable path. Reject legacy enable requests after cutover. | Integration owner |
| Private project restore | Restore reports privately. Recheck permissions before restarting schedules. Require fresh public approval and new addresses. | Recovery operator and project administrator |

## Stable release decisions

| Evidence | Required result |
| --- | --- |
| Reader and editor review (waived for 3.0) | A reader distinguishes live and captured values without assistance. An editor repairs a stale selection. An administrator predicts the visitor's exact access before approving it. Check desktop, narrow layouts, both themes, keyboard and touch. |
| Accuracy and access | Compare live results across UI, REST and Client MCP with the same authorized filters. Check an edition against its captured values. Verify duplicate imports, rejected writes, version conflicts, revocation and isolation across two independent projects. |
| Capacity | Follow the [usage matrix](capacity-diagnostics.md#local-usage-matrix). Measure p95 data and visible plots separately. Target **2 s** for three calendar months at 10 and 25 readers, **5 s** for one two-year reader alone and alongside 24 quarter readers. Report synchronized and staggered opens, cache settings, imports and backups separately. Check scheduled work for interference. |
| Missed targets | Record the affected workload, sample count, observed p95, time breakdown and unresolved causes. Use the fixed RC.4 reference to identify regressions under comparable conditions. Retain the original results. An interrupted or unrun measurement stays open. |
| Installation and recovery | Validate 10 projects, 150 catalog entries for dashboards and three years of stored history independently of the usual read range. Rehearse restore against the [release contract](release-contract.md) objectives of at most 24 hours lost and 60 minutes to recover. Record site acceptance separately from local checks. |
| Release record | Publish upgrade instructions, compatibility matrix, known limits, rollback evidence and the exact SemVer shown in the UI. Hold promotion for data discrepancies, access leaks, unrecoverable upgrades or outstanding release decisions. |

## Working agreement

Use one `feature/*` branch per listed change. Follow the [architecture](architecture.md) and [verification guide](implementation.md). Use synthetic fixtures, disposable databases and success and refusal cases. Run unit and regression integration tests by default. Schedule browser acceptance, recovery and release rehearsals separately. Performance runs require an explicit request. Keep GitHub Actions disabled while the repository is private. After approved merges into `main`, preserve evidence, clean generated files and verify the release tag against the exact published commit.

**Deferred** — Cross-project portfolios need a separate role model and evidence that units, calendars and definitions are comparable. External collectors, arbitrary SQL and automatic distribution of report contents remain outside this plan.
