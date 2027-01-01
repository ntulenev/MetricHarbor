# Report editions

A report edition captures the displayed aggregate readings on a published page.
A saved live view remembers the selection and continues to read the latest observations.

## Prepare a draft

1. Open a published page as a project editor or administrator. Choose the dates and filters.
2. Select **Report editions**. Resolve any pending changes with **Apply filters** or
   **Discard changes**, then reopen the dialog. Check the applied values, linked widget
   counts and fixed dates. Check any incompatible widgets and the remaining project
   capacity, then choose **Prepare draft**. The report uses every supported
   aggregate widget on the page, including inactive chart tabs. Each widget keeps its
   own filter restrictions, effective period, reporting zone and pinned metric version.
3. Review the formatted readings, units and last deliveries. The table shows the exact
   decimal beneath any rounded result. **No value** marks an unavailable reading.
   A measured zero remains zero. Entirely absent reporting days, weeks and months appear
   as missing rows. Calendar exclusions apply before checking for gaps. Missing individual
   group members cannot be inferred when another group reported for the same period.
4. Choose **Publish to project members**. Missing values, stale readings, empty ranges
   and gaps require a reader-visible explanation of up to 500 characters. Keep private
   investigation notes in the alert center.

Editors can inspect drafts and withdrawn reports. Readers can open only published editions
while they remain members and the source page remains published. The portal checks those
conditions on each read and before downloading values. Anonymous visitors, the demo
profile and service credentials cannot use editions. Withdrawal stops future reads.
Copies already downloaded remain with their recipients.

## Find a report

Open **Reports** in a project to search all retained reports available to you.
**Report updates** is a separate opt-in feed. Search for a dashboard, page,
team view, selected filter label or value, or edition ID. Use the short reference
next to **Captured** to distinguish similar reports. Dashboard and page filters use
the newest accessible captured names. Older reports retain their original names.
Dates match reports that overlap the selected range.
The start is inclusive and **Until** is exclusive. For March, use March 1 to April 1.
Choose **More filters** to narrow results by dashboard and page, team view,
completeness or correction status. Editors also have a status filter.
Select **Apply filters**. The default order puts the most recently captured report first.

Open the page title to see the edition. Copy its address to share with another
signed-in project member. Closing a report returns you to the search, page,
scroll position and focused link. Use **Back to reports** if a saved address
has expired or become unavailable. A shared link grants no access.

### History on one dashboard page

Open **Report editions** from a published page. Search by date, name, filter value
or edition ID. Searching for an original ID includes its direct corrections.
Use **Show** to find corrections or incomplete captures. Editors can also select
drafts, published or withdrawn editions. **All editions** keeps the search while
the dialog stays open. When you reach this list from **Reports**, reloading its
address opens the same dashboard page’s history. Close it to return to the
library search. **Reset filters** restores the whole list.

**Older edition** and **Newer edition** move through accessible captures for
the page in capture order, independently of the list filter. **Edition details**
shows the full identifier, revision of the published dashboard and expiry date.
Expand **Published corrections** to follow a correction from its original.

## Follow up on a reading

Project editors and administrators share a private queue. Readers can still see the
published report. They cannot see follow-up counts, notes, owners or history.

1. Open a published edition in **As reviewed** view and select **Follow-ups**. From
   **Reports → Follow-ups**, choose a report edition and press **Apply**.
2. Select **Record decision**, choose a widget and the captured row, and write up to
   1,000 characters. Check the date, group and value. A gap means there was no reading.
   A zero is an observed value. Reports with no rows cannot receive decisions.
3. If a delivery problem is already tracked, choose **Link an existing quality issue**.
   Only active issues on the widget's dataset are offered. The Quality inbox remains
   the place to resolve that issue. If it closes before you save, the form keeps your
   note so you can select another issue or save without linking one.
4. Choose **Save decision**. Select an eligible editor or administrator and a due date,
   then **Assign**. You can change either field or **Unassign** to clear both.
5. In **Reports → Follow-ups**, filter by edition, owner, inclusive due date and
   status. Select **Open reading** to inspect the exact captured value and see who
   changed the assignment. **Close follow-up** keeps the history. Filter by **Closed**
   to reopen it. Reload if another editor saved a change first.

The note stays with that edition. A correction has its own queue entries. If an
owner leaves, **Former member** indicates that another editor should take over.
Withdrawal, expiry, project archive and removal of the published page hide the work.
See [retention and restore](backups.md#private-report-decisions) before copying a project.

## Revisit a dashboard

**Charts** shows the captured sections, chart tabs and colors. Expand a section, hover
over a point or focus a line chart and use the arrow keys to inspect it. The display
uses only the edition response. Chart tabs never refresh the selection, fetch records
or open a live metric. **Exact values** shows all widgets including inactive tabs,
calculation settings, calendar gaps and unrounded decimals. Older editions open in
this view automatically. The portal remembers your chart or table choice while the
report dialog stays open. **Live now** is a separate, explicit request.

## Print and save a PDF

Choose **Print / Save PDF** from a saved edition or a comparison of saved editions.
Choose a printer or **Save as PDF** in the browser print dialog. Disable browser
headers and footers to omit the local portal address. The portal checks access and
revision again before preparing the document locally. It includes every widget,
inactive tabs, all result rows, exact values, units, effective filters, capture dates,
approval status, daily trend readings, rate inputs and correction references when
available. Comparisons print every change and
unchanged row, even with **Changes only** enabled. A shared scale per widget
shows negative and positive values around zero. Live readings remain available
as a CSV. Store downloaded files according to your project's access policy.

## Compare and correct

Check the dashboard, page, team view, period and edition identifier before approving
a draft. The review queue separates coverage at capture from current alerts and delivery
issues. The latter can change while a draft awaits approval.

Choose **Preview draft** for unpublished results or **As reviewed** for an approved
edition. **Live now** recalculates the same selection. **Compare with live** aligns
each widget by period and group. The table marks changed, added, missing and unchanged
values before rounding. Choose **Changes only** to hide unchanged rows in a mixed table.

Choose **Compare editions**. **Use previous period** appears for a single complete
published match immediately before the selected period. Whole calendar months
align to the preceding months, including leap February. Other periods look back
the same number of days. If several editions fit, check the capture time and
original or correction label before selecting a **Baseline edition**.
The short reference comes first in the picker. If a correction arrives before
you confirm, check the new options. An incompatible calculation is removed
from the choices for that comparison until you close the dialog.
You can also select an incomplete edition manually and read its explanation.
Check dates on each widget. Fixed-date widgets can compare the same range twice.
The picker never fills gaps with live readings.

Both editions must be published on the same page and publication with matching filters,
widgets, versions, units, groupings, calendars and calculations. The picker shows only
eligible summaries. The portal checks both full readings before displaying a comparison.
It subtracts the baseline from the selected edition before rounding. Each widget shares
one scale across its paired bars, including negative values. Dates align by day, Monday
week or calendar month from the start of each effective range. A missing day never
shifts the following values. **Unpaired** identifies a period without a calendar
counterpart, including a weekend or holiday excluded by one reporting
calendar and an extra day in a longer month. These rows have no delta and are excluded from **Changes only** and
from the number of comparable rows. A gap within a shared period still counts
as a change if the other edition contains an observation. Compare totals with care
when periods have different lengths. They are never normalized to a daily rate.

### Read the change summary

Counts cover every widget and every comparison row, including later pages.
The summary, exact values and printout follow the saved grid, keeping tabs together.
When titles repeat, use the section, tab or filter shown with each title to
identify the right metric. Charts keep their series keys on the plot’s theme surface.
Each observation counts once per widget. A zero is a measurement. An explicit
null and an absent reading both mean no measurement. A transition between them
counts as unchanged. Adding or removing a zero still counts as a change. A missing
observation, an added observation and an unpaired date have separate counts.
Select a KPI or an underlined count to reveal the first matching row. This
clears **Changes only** for that widget and moves to the correct page.
The printed summary and exact rows use the same calculation.

A changed KPI shows its two values and exact difference. For percentages and
rates, the difference uses percentage points. Other units also show relative
change rounded to two decimal places when the baseline is positive.
A target crossing requires a visible, identical threshold and direction in both
captures. Reports without saved chart metadata retain their exact tables.
Metrics with different units stay in report order.

### Export or correct a report

Download a CSV in either single-report view. Each row includes the exact decimal string,
group state, effective and original filters, capture explanation and correction reference.
The report and CSV identify the aggregation, grouping, running total or moving average,
reporting calendar, target, previous value and daily trend where applicable. A running
total already includes earlier readings. Earlier captures with unknown calculations
are marked explicitly. Calendar gaps are separate from empty or missing groups.
Withdrawn drafts and withdrawn publications carry distinct labels in the file and filename.
Missing values are blank. A live export includes both the original and new capture times.

Choose **Prepare corrected edition** to make a linked draft with the original selection.
Comparisons require verifiable matching calculations, including for draft corrections.
If an older capture lacks this information, open each edition separately for exact values.
Publishing the correction keeps the original unchanged. Choose **Compare with original**
to see the differences or **Open original edition** to inspect the earlier report.
**Back to correction** returns to the newer edition. If the original expires or is
withdrawn, the correction remains readable under its own access and retention rules.
If **Open original edition** detects that the original has expired, the portal
clears the comparison and reopens the correction after checking your access.

For example, morning and afternoon readings of 12 and 8 give a reviewed total of 20.
Correcting 8 to 10 makes the live reading 22. Publishing a corrected edition makes both
values available to reviewers. Withdrawing the first edition removes it from reader access.

A new dashboard publication stops live comparisons, approvals of earlier drafts and
corrections against the earlier layout. Open the republished page and prepare a fresh
draft. Previously approved results remain readable while the page is still published.
A retired page, project archive, access removal or expiration prevents reading.

## Limits and recovery

- Up to 16 aggregate widgets per page. Supported types are KPI, line, bar, stacked bar,
  heatmap, ring, availability and labeled bars. Unsupported widget types, record links,
  record sections, planning-year sections, hourly readings and rankings reject the entire
  request. Use a summary page when a dashboard includes detail tables.
- New captures preserve chart types, section and panel settings, captions, colors,
  display readings, widget titles and positions, pinned versions,
  periods, filters, freshness and the publication revision in one transaction. Raw rows,
  chart annotations, personal notes and incident history are excluded. Earlier captures
  retain their tables. They never inherit settings from a newer dashboard.
- A capture must fit the normal page point limit and a 2 MiB serialized draft.
  A project can retain 200 editions including drafts and withdrawals. Each expires 365
  days after capture. Access ends on expiry. A subsequent successful capture in that
  project removes expired rows. Monitor storage for inactive projects separately.
- Migration 028 adds the report table. Keep an installation backup with the matching
  keys, application and operator configuration. Project data packages exclude editions.
  After restoring the installation, run the [quarantine procedure](backups.md) in
  isolation. Published editions revert to drafts for a new approval decision. Reconcile
  revoked access and withdrawn reports before reopening. To roll back, restore the
  matching pre-upgrade installation and account for later writes separately.

## Schedule capacity and recovery

Editors and administrators can check `GET /api/v1/projects/{projectId}/reviews/capacity`.
`used` counts all unexpired editions. `firstExpiry` gives the earliest UTC release
time. `annual` estimates demand from enabled schedules over the 365-day window.
Plan for up to 54 weekly (including an immediate catch-up) or 13 monthly runs per schedule. For example, three
weekly reviews and two monthly reviews budget 188 slots. Allow headroom for
manual captures and corrections. Four weekly schedules cannot fit.

Open **Project health → Report reviews → Schedules** to check the first run
that would run out of space. The forecast groups simultaneous cutoffs, releases
slots expiring at or before each cutoff and lists the team views competing for
the remaining space. Corrections count once under their current status.
**What if I pause a schedule?** shows each pause independently, the drafts
avoided and the first conflict left after that pause. It never changes a schedule.
The estimated annual maximum can exceed the exact number of calendar cutoffs.
The API returns the same status counts, run count, conflict and pause projections
in `plan`. A null `constraint` means the current calendar fits the next 365 days.

Before enabling a schedule, the server checks the annual budget and projects
each run against actual expirations in the reporting zone. This forecast
reserves no slots. Later manual captures can still fill the project. Every
capture checks the same 200-edition quota under the project write lock. A
failed transaction releases its slot. A full project returns HTTP 409 with
`report_capacity`. An oversized draft returns HTTP 413 with `too_large`.

When capacity runs out a scheduled capture pauses with **capacity reached**.
Wait for expirations, reduce the cadence or pause other schedules, then
explicitly re-enable the affected schedule. Withdrawing an edition preserves
its audit history and consumes capacity until expiry. Editing a team view
pauses the associated schedule immediately. Review the new filters before
enabling it again. Deleting the view retires its schedule. A replacement
view requires a new schedule.

The review inbox separates immutable capture-time coverage from current
signals. Alerts apply to the captured metric version across all groups when
the active incident overlaps the widget period. Delivery issues concern
the same dataset and period. Missing-group issues are restricted by the
applicable field selections. The inbox identifies the most recent matching
issue for each widget. Late deliveries can resolve current signals without
changing the captured readings. Notifications for readers omit these signals.

## Authenticated REST

Use the prefix `/api/v1/projects/{projectId}/editions`. Each ID is a UUID.
Use a fresh edition ID for a capture. Retrying an identical capture with the same ID
while retained returns the existing result. A new edition returns 201 with its Location.
An identical retry returns 200. Both include the edition ETag. Equivalent repeated field values are deduplicated and sorted.
Reusing the ID for a changed selection or after expiry returns 409. Successful
capture IDs stay reserved within the project through the append-only audit history,
including after the expired readings are purged. Keep that history intact on restore.
An expired link remains unavailable. An invalid period or grouping
returns 422, including during replay. Corrections follow the same rules.

| Method and suffix | Purpose |
| --- | --- |
| `POST /{id}?dashboard=…&page=…&publication=…&from=2028-02-01&to=2028-03-01` | Capture a draft. The last day is excluded. Supply page filters as `filter.{fieldId}` and repeat for alternatives. Add `previous={editionId}` to link a correction. |
| `GET /catalog` | Search all accessible retained editions in this project. |
| `GET ?dashboard=…&page=…` | List page summaries newest first. Compare `publication` with `currentPublication` to detect a changed source. |
| `GET /{id}` | Fetch a retained edition and its ETag. |
| `GET /{id}?live=true` | Recalculate with the same publication, effective dates and filters. A changed publication returns 412. |
| `POST /{id}/publish` | Send `{"reason":"Awaiting the final delivery"}` or `{}` for a complete draft. Include the current ETag in `If-Match`. |
| `POST /{id}/withdraw` | Withdraw a draft or published report using its current `If-Match` value. |

### Search the catalog

For published editions matching “Central” during March, send this request
with a project member’s authorization.

```http
GET /api/v1/projects/{projectId}/editions/catalog?q=Central&status=published&from=2028-03-01&to=2028-04-01&limit=20
```

An example response excerpt with one matching report follows. The
[OpenAPI schema](openapi.json) describes the complete entries.

```json
{
  "total": 1, "cursor": 0, "nextCursor": null,
  "items": [{
    "id": "8515a122-1b9f-420f-815d-99d1ca10109e",
    "dashboardName": "Operations", "title": "Deliveries",
    "from": "2028-03-01", "to": "2028-04-01", "status": "published",
    "filters": {"73e41775-ca18-4e88-9ba9-721d67fb211a": ["Central"]},
    "selectionLabels": {"73e41775-ca18-4e88-9ba9-721d67fb211a": "Area"}
  }]
}
```

- `q` searches captured names, selected page filters and edition or original IDs
  without regard to case. `view` matches an exact captured team view name.
  Both accept up to 256 characters. Supply `dashboard` when filtering by `page`.
- `from` and `to` require `YYYY-MM-DD`. The start is inclusive and the end
  exclusive. Overlapping periods match. Invalid dates, reversed or empty ranges
  and duplicate query parameters return HTTP 400.
- `status` accepts `published`, `draft` or `withdrawn`. `incomplete` and
  `correction` take `true` or `false`. Readers only see published reports.
  The `sources` and `views` options reflect authorized editions before filtering.
- `order` accepts `newest` (default), `oldest` or `period` (latest end first).
  `cursor` defaults to zero. `limit` accepts 1–200 and defaults to 50.
  Use `nextCursor` for the next page until it is null. Each request uses a fresh
  snapshot. Compare the opaque `inventory` value across pages of the same search.
  If it changes, restart from zero with the same filters, as the library does.
  When `useFullId` is true, the short reference also occurs on another matching
  edition. Display the complete ID to distinguish them. For example, a reader
  requesting `GET /catalog?status=draft` receives `"items": []`, `"total": 0`
  and `"nextCursor": null`. Visible sources and views can still be present.

The library opens `/{slug}/overview/reports/{editionId}`. Page history uses
`/{slug}/overview/reports/history~{dashboardId}~{pageId}`. Reserved slugs
use `/projects/{slug}` as the project prefix, for example
`/projects/admin/overview/reports/8515a122-1b9f-420f-815d-99d1ca10109e`.
These addresses require membership.

Use [the regression checks](implementation.md#current-default) with disposable databases.
The [report scenario](../tests/reports.mjs) covers corrections, role isolation, restart,
stale revisions, missing periods, approval, withdrawal and loss of access.

## Recurring review approvals

An administrator opens **Project health → Report reviews**, selects a dashboard,
team view and frequency, and checks the page, filters and most recently completed
period in the project time zone. The schedule replaces saved dates with complete
weeks or months. The first eligible draft is queued immediately. A period already
captured for the same view and frequency waits for the next boundary.
A changed selection cannot claim a draft from an earlier selection as its own.

For example, to enable monthly drafts, send `PUT /api/v1/projects/{projectId}/reviews/{view}`
with the current schedule revision in `If-Match` (use `"1"` for a new schedule).
Copy both source revisions from the team view the administrator reviewed.

```json
{"enabled":true,"frequency":"monthly","viewRevision":2,"publication":7}
```

Missing source pins return 428. Stale pins or a stale schedule revision return
412 without scheduling any work. The portal keeps the chosen frequency, reloads
the selection and shows the previous and current details for explicit approval.
A pause needs only `enabled: false`, the frequency and the schedule revision.

Republishing a dashboard, switching its data source, changing the project zone,
archiving the project, removing the approving administrator's rights or changing
the team selection suspends affected schedules. The previous draft reference is
retained. Restore the source and explicitly approve the schedule again.
The schedule list shows up to 25 retired team views. Their run history remains
available for duplicate prevention. Suspended schedules consume no annual demand.

`GET /reviews/inbox` and `GET /reviews/notifications` use the project prefix
`/api/v1/projects/{projectId}`. Use `cursor` (zero-based offset, default 0)
and `limit` (1–200, default 50). Each response includes `total`, `cursor`,
`nextCursor`, `subscribed` and `items`. A null next cursor marks the final page.
The queue orders newest first with a stable identifier tie-breaker. Each request
reads a fresh snapshot. Restart at the first page after approving drafts.
