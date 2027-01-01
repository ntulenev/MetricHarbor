# MetricHarbor feature roadmap

**[Roadmap to 4.0](roadmap-4.0.md)** — Guide teams through their first dashboard, track report decisions, rehearse recovery and compare projects with compatible metrics.

The stable release is [3.4.0](release-3.4.md). See the [release history](release-history.md) for verification results.

## 4.0 · Member portfolios

[4.0.0-rc.4](portfolios.md) compares live published versions across up to five member projects.
It distinguishes queued assessments, unresolved delivery issues and unmonitored history.
All three withhold a combined reading.
[Release qualification](release-4.0.md) covers the candidate and the remaining work before stable.

## 3.8 · Project standards

Use [portable project standards](templates.md#project-standards) for reviewed rollout to individual projects.

## 3.7 · Agent deliveries

Start with the [writer handoff and exception process](team-operations.md#agent-deliveries).

## 3.6 · Team operations

See [operating several projects](team-operations.md) for the operator inbox, setup checks and monthly deadlines.

## 3.5 · Retention and recovery · 3.5.0-rc.1

Review the [schedule forecast, backup coverage, restore rehearsal and catalog decision](retention-3.5.md).

## 3.4 · Report follow-up

[3.4.0](release-3.4.md) adds private decisions, assignments and a queue for reviewing exact captured readings. [Try the workflow](report-editions.md#follow-up-on-a-reading).

## 3.3 · Guided project setup

[3.3.0](release-3.3.md) connects dataset suggestions, import validation, metric previews, dashboard drafts and service access checks. [Try the guided route](getting-started.md#try-it) with the synthetic workspace.

## 3.2 · Project reports

The [report library](report-editions.md#find-a-report) brings authorized history
from every page into one search. The [change summary](report-editions.md#read-the-change-summary)
connects KPI changes, target crossings and missing values to the exact rows.
[Nerpa](nerpa.md) guides members through dashboards, previews and saved reports.
See the [five phases and release checks](release-3.2.md) for scope and compatibility.

## Earlier milestones

The [3.0 roadmap](roadmap-3.0.md) covers alerts, saved views, dated reports, scheduled reviews and approval of individual dashboards for public access.

For 2.11 see [report layouts](report-layouts.md) and the [2.11 verification record](release-2.11.md).

For 2.10 see the [chart guide](visualizations.md) and [2.10 verification record](release-2.10.md).

For 2.9 see the [dashboard context guide](dashboard-context.md) and [2.9 verification record](release-2.9.md). See the [authoring guide](proposals.md) and [2.8 verification record](release-2.8.md). Earlier milestones include the [quality inbox guide](quality.md) and [2.7 verification record](release-2.7.md). The [dashboard reuse guide](templates.md) covers the [2.6 candidate](release-2.6.md). The [exploration guide](exploration.md) covers the [2.5 candidate](release-2.5.md). The [goals guide](goals.md) covers the earlier [2.4 candidate](release-2.4.md). The roadmap starts with a question a dashboard reader asks every week. *Did we hit our target, what changed, and where should I look next?* The first release answers the first two parts on one KPI. The second takes the reader from that KPI to the relevant breakdown.

The table records the original delivery order. See each release record for verification scope. The [2.3 release notes](release-2.3.md) track installation acceptance and the known latency misses separately.

| Order | Milestone | What a team can do | First useful result |
| --- | --- | --- | --- |
| 1 | [2.4](#24-goals-and-comparisons) | Compare a KPI with its goal and previous period | Publish a target on an existing metric |
| 2 | [2.5](#25-follow-a-number-to-its-source) | Open the breakdown behind a change | Select a point and arrive on a filtered detail page |
| 3 | [2.6](#26-reuse-a-dashboard-in-an-existing-project) | Reuse a dashboard without duplicating datasets | Map one template to local metric versions and preview a draft |
| 4 | [2.7](#27-delivery-and-quality-inbox) | Find and resolve unexplained data changes | See one actionable issue per delivery problem |
| 5 | [2.8](#28-assisted-authoring-with-human-review) | Prepare a dashboard with an authorized assistant | Review a proposed design before creating a draft |
| 6 | [2.9](#29-explain-changes-on-a-dashboard) | Explain changes directly on a chart | Show a release and a maintenance window with separate visibility |
| 7 | [2.10](#210-advanced-visualizations) | Read a distribution and compare trends | Explore orders by store and compare daily orders with revenue |
| 8 | [2.11](#211-report-layouts-and-reader-tools) | Keep summaries easy to read and inspect individual values | Switch chart tabs, inspect records, and reproduce a filtered total |

**Why this order.** A goal makes an existing dashboard more useful without requiring a new data feed. Detail links then give the reader a way to investigate a missed goal. Templates can reuse both features once their publication rules are clear. A quality inbox can move earlier if incomplete deliveries are the most frequent reason readers mistrust a dashboard. Assisted authoring needs the catalog, mapping and draft review first.

At each review, ask a reader or editor to complete the acceptance example with a synthetic project. Record whether they finished without help, the time taken and any incorrect conclusions. Compare the same task in the current portal. A faster task with a wrong answer still fails.

## What teams already have

A project can already contain several dashboards, each with pages, sections and published versions. Teams can use [saved views, personal comparisons and history](daily.md), review stale deliveries, [migrate a source](migrations.md), restore a [private backup or configuration copy](backups.md) and grant [scoped API and MCP access](api.md). The roadmap builds on those workflows. Collectors and upstream credentials remain outside MetricHarbor.

For example, one fictional project can have **Stability**, **Code Quality** and **Time to Market** dashboards. A shared definition of a successful run should give the same answer in all three, even when each page has a different layout.

## 2.4 Goals and comparisons

**Outcome.** An editor can publish a card that reads **90% on time · target 95% · down 3 percentage points**. A viewer can inspect the date range, inputs and status without opening the designer.

| Order | Feature branch | Scope | Acceptance example |
| --- | --- | --- | --- |
| 1 | `feature/metric-goals` | Add an optional versioned target, unit and direction. Start with one upper or lower bound. Let the editor preview a draft and opt a widget into showing the target. | Existing publications keep their old meaning. A duration at or below 4 hours meets the goal. A missing duration has no status. |
| 2 | `feature/kpi-comparison` | Let editors choose the previous equivalent period. Show the two exact periods, current and previous readings, change and freshness. Reuse the comparison details and accessible values view. | A change from 93% to 90% is a decline of 3 percentage points. A zero prior count permits an absolute change but no relative percentage. |
| 3 | `feature/ratio-of-sums` | Add a guided rate definition using two compatible numeric fields from one dataset. Sum matched rows before division and round once for display. | Two groups with 1 of 2 and 8 of 8 on time produce 9 of 10, or 90%. The unweighted mean of group percentages would give 75%. |
| 4 | `feature/goal-charts` | Draw an optional reference line and label in the metric unit. Add a status word and shape. Keep the line, legend and ticks apart. | A keyboard or touch user can inspect the actual value, target and gap. The same information is available in the table and in forced colors. |

**Rules for the first release**

- Preserve existing manual comparisons. A published target belongs to a pinned definition. A personal reference never changes the shared target.
- Compare complete calendar periods in the project's reporting zone. For a partial period, label both cutoffs and compare the same elapsed span. Explain any missing comparison. Test leap days and clock changes.
- For a rate, apply the same filters to both inputs. Reject incompatible grains and prepared percentiles. Exclude incomplete pairs consistently, show how many were excluded, and return no rate when the denominator is zero. Keep a real zero numerator visible.
- Keep the ordinary eight-widget page on a combined read. Include comparison data only when requested. A correction must invalidate the affected periods together. Preserve exact decimal strings across UI, REST, Client MCP and exports.
- Rehearse upgrading a project without targets, restoring an older backup and rolling back the application. Test publication conflicts, denied grants and anonymous reads. Public results must omit internal owner details and private notes.

**Recommended first review.** Use an existing duration metric and add a single target. Demonstrate draft preview, explicit publish, an unchanged older publication, a missed goal, a missing reading and a reversal. Review this before committing to additional calculation types.

## 2.5 Follow a number to its source

**Outcome.** Select a week on Stability, open a service breakdown for that week, inspect the largest contributors and return to the original chart with the selection intact.

1. **Linked detail pages** — `feature/dashboard-detail-links`. Bind an action to a published page in the same project. Pass the selected time bucket and compatible field values by stable ID. Support a keyboard action and a touch menu alongside point inspection. Preserve Back navigation.
2. **Filter controls** — `feature/dashboard-filter-controls`. Show the effective period, linked filters, local restrictions and fixed-period exceptions. Add multi-select, a searchable list of allowed values, clear-one and reset-all. Use intersection for local restrictions. Explain a conflicting filter or an empty result.
3. **Ranked tables** — `feature/ranked-tables`. Add sorting by value or change, a row limit, stable tie handling and optional conditional formatting. Show the full group count. Keep the untruncated authorized data available for inspection and export.

**Accept when** a selection never widens the reader's access. Recheck the target publication and grant on every navigation. Do not send private filter values into public links. A retired destination offers a way back. A late response cannot overwrite a newer selection. Test anonymous viewing, revoked access, unrelated fields with identical labels, two dashboards and one narrow screen.

## 2.6 Reuse a dashboard in an existing project

**Outcome.** A second project can adopt the Stability layout against its own data without creating another project or copying observations.

1. **Metric discovery** — `feature/metric-discovery`. Search by name, code, category and owner. Show units, grain, compatible dimensions, current version, freshness and affected publications. Respect audience visibility in results and suggestions.
2. **Template mapping** — `feature/dashboard-templates`. Save an approved layout with required metric and field descriptions. Map it to local versions in an existing destination project. Preview unresolved bindings, units, aggregation, field types, goals and detail links before applying.
3. **Draft review** — `feature/template-review`. Create new IDs, show a preview with destination data and list changes. Require an explicit publication and audience confirmation. Keep template reapplication idempotent and allow cancellation without changes.

**Accept when** the same metric code can mean orders in one project and releases in another without automatic binding. A unit mismatch must block the mapping. The template must carry no observations, access lists, account identifiers, grants, private filter values or reusable public addresses. A failed import creates no partial dashboard.

## 2.7 Delivery and quality inbox

**Outcome.** When a weekly load is incomplete, an editor sees the affected dashboards, can find the receipt, correct the problem and confirm recovery.

1. **Delivery rules** — `feature/delivery-rules`. Extend existing freshness checks with an expected reporting window, grace period, required groups and optional completeness checks. Start with late delivery and missing groups. Distinguish a timely delivery containing old observations from a missing delivery.
2. **Issue history** — `feature/quality-inbox`. Group repeated failures by rule, dataset and reporting window. Add acknowledgement, assignment, comments and automatic resolution after a successful check. Link the authorized user to the existing correction and receipt screens.
3. **Monitoring feed** — `feature/quality-events`. Offer a read-only, scoped event feed with a cursor and stable event IDs for an external notifier. Retain the existing command-line check. Keep notification credentials and delivery outside the portal.

**Accept when** replaying a batch creates no duplicate issue. A corrected slice closes the right issue and leaves unrelated periods alone. A restart cannot lose acknowledgement history. Public viewers may see the approved freshness label only. Internal comments, identities and receipts stay private.

## 2.8 Assisted authoring with human review

**Outcome.** An editor can request a proposed dashboard from an approved catalog, inspect the result and publish through the ordinary designer.

1. **Proposals** — `feature/dashboard-proposals`. Define a bounded, versioned draft proposal using existing metrics and layouts. Return validation errors for unknown bindings, unsafe filters, unsupported calculations and overlapping positions. Use the same validation as the designer.
2. **Scoped authoring** — `feature/authoring-grant`. Introduce a separate, opt-in permission for submitting proposals. Keep existing Client MCP read-only and existing ingestion grants unchanged. Do not grant publication, source editing or membership changes.
3. **Human review** — `feature/proposal-review`. Show a diff, provenance and preview. Let an authorized editor reject the proposal or adopt it as a new draft. Check revision and permissions again at adoption and publication.

**Accept when** replaying a request is idempotent, a changed source requires revalidation, and a revoked author cannot submit again. A proposal alone must never expose a draft to viewers or enable public sharing. Record who proposed, adopted and published each revision.

## 2.9 Explain changes on a dashboard

1. **Chart annotations** — `feature/chart-annotations`. Add dates and ranges to time charts and inspect events with the keyboard or pointer.
2. **Dashboard content** — `feature/dashboard-content`. Explain a section and add formatted text, notices and safe links above or below the charts.
3. **Publication** — `feature/annotation-publishing`. Publish each revision with an explicit audience, review changes in history and retrieve permitted context through REST and MCP.

**Accept when** a reader can identify which release coincided with an incident, discover a maintenance window during a delivery gap and tell which explanation applies to a single series. A private note must stay out of public and scoped responses. Check the narrowest chart in each theme before stable promotion.

## 2.10 Advanced visualizations

1. **Stacked bars** — `feature/stacked-bars`. Keep positive and negative contributions separate and mark incomplete buckets.
2. **Heatmaps** — `feature/heatmaps`. Use stable intensity, explicit gaps and two-dimensional keyboard navigation.
3. **Dual axes** — `feature/dual-axis`. Pin two authorized versions, align their calendars and preserve the units on independent scales.
4. **Legends and inspection** — `feature/chart-interaction`. Keep keys outside the plot, isolate a series, inspect precise readings and expand a crowded chart.

**Accept when** a reader can identify a missing bucket, trace a contribution to one group and read two different units without relying on color. Check the [synthetic walkthrough](visualizations.md#try-it-with-the-sql-demo) at narrow and wide sizes in each theme before stable promotion.

## 2.11 Report layouts and reader tools

1. Configure [compact reports](report-layouts.md) with chart tabs, linked filters, and optional record tables.
2. Open a published page by its [readable path](api.md#workspace-links) or an existing bookmark.
3. Use [reader controls](daily.md) to find a favorite, preview a metric, check its filters, compare totals and export values.

**Accept when** a reader can reproduce a filtered total without editing the dashboard and an editor can reuse the layout with compatible local metrics. Verify visibility, chart labels and keyboard controls at narrow and wide sizes before stable promotion.

## Later options and decision points

| Idea | Evidence to collect before scheduling |
| --- | --- |
| Guided setup | Show that a second person can resume a project, publish two pages and verify the same filtered total through the portal, REST and MCP. |
| Cross-project portfolio views | A clear cross-project role model and evidence that units, definitions and calendars can be reconciled without disclosing inaccessible projects. |

## Delivery and release checks

- Use separate feature branches, synthetic fixtures and a reviewable vertical slice per branch. Document the UI, API and MCP effects, permissions, upgrade path and rollback. Preserve existing links and default behavior for older projects.
- Test success and refusal paths in the owning aggregate, request contracts and browser. Include viewer, editor, administrator, anonymous and scoped-service cases where relevant. Check narrow screens, both themes, keyboard, touch and forced colors.
- Keep GitHub Actions disabled while the repository is private. Use [unit and regression integration checks](implementation.md#current-default) by default. Run [the usage matrix](capacity-diagnostics.md#local-usage-matrix) and other performance tests only on explicit request. For those runs track the 25-viewer maximum and separate the usual three-month case from one occasional two-year reader. Report misses and coverage without changing the budgets.
- Review results before promoting a release. Clean generated outputs after each merge. Record independent installation acceptance separately from the local candidate results.
