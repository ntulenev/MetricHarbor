# Working with live data

To explain a release, incident or period of maintenance to dashboard readers,
[add a chart event or a section description](dashboard-context.md). The editor
can publish these changes to other project members. Personal notes remain in
the browser.

To check whether the expected observations arrived for a day or week, set up
[reporting windows and the quality inbox](quality.md) in Project health.

**Project health** is available to editors and administrators. Review delivery times separately from
corrections and actual coverage. Use the affected dashboard links to inspect publications. Open a
failed receipt from its dataset. Administrators can select an active owner and an expected interval
in hours. Zero disables the check. Run the following in a scheduled monitor with a database role
allowed to read the view. Alert on nonzero exit and on a missing check. The query requires no page traffic.

```sh
psql -X -v ON_ERROR_STOP=1 -f src/Persistence/Operations/check-deliveries.sql
```

- **Review observations** filters by UTC date, exact dimension value or batch UUID. Edit up to 100
  non-key numbers, supply a reason and check the before and after table. Undo restores the previous
  rows together. If a selected row changed in the meantime, reload and reconcile it separately.
  Revising a field label on the dataset page leaves the machine code and existing metric snapshots intact.
- **Access review** lists project members, blocked accounts, last audited actions, grants, recent use,
  expiry and public exposure. Review selected subjects before revoking up to 100 grants together.
  The last audited change need not equal the last sign-in.
- **Publication history** in the designer compares saved layouts. Restore as a new draft, preview against
  today's observations, check the audience, then publish. Applied edits and layout moves are also saved
  in this tab when browser storage is available. Signing out clears that account's tab copies.
- **My views** saves the applied dates and filters to your account. Choose a personal default
  for a page, or import a [legacy browser selection](live-views.md#personal-selections).
  Notes and comparisons stay on the device.
- On **Dashboards**, select **Favorite** to move a dashboard to the top and add it to
  the **Favorites** list. Select **Favorited** to remove it. Published dashboard favorites sync
  across devices for your account and project. Drafts, older browser favorites and changes
  made while sync is unavailable stay on this browser. Remove a browser-only favorite and
  mark it again when connected to save it to your account.
- **Metrics** lets readers search the versions used on published dashboards. Expand **Details** for
  dashboard links, dimensions and delivery time. **Preview** opens a read-only calculation for the
  chosen version. It starts with the last three complete calendar months, across all values.
  Choose several values per dimension, press **Done**, then **Calculate**. Values within
  a dimension are alternatives. Selections across dimensions must all match.
  From a widget, **Info → Preview with these filters** starts with its effective dates,
  dimensions, version and grouping. Grouped previews display up to 100 readings.
  The **Until** date is excluded. A preview never changes dashboard settings or observations.
- **Info** (ⓘ) shows a widget’s calculation, dates, effective filters and delivery time.
  The **Actions** menu (…) offers **Download CSV** for returned points. Import as text to keep
  exact decimal strings and quoted spreadsheet-safe values.
- Signed-in readers can use **Actions** → **Compare** on sums. The widget total includes all
  returned groups. Compare with a number or a metric that uses the same unit, time zone and dates.
  The reference uses all values unless you select its own filter. The difference is the widget
  total minus the reference. The percentage is the widget total divided by the reference times 100.
  A zero reference has no percentage. A personal minimum applies to the widget total.
  Check **Remember this comparison in this browser** before comparing to retain the settings and
  private note. Clear the checkbox and compare again to remove them. Shared targets stay unchanged.

## Reading charts

For [stacked bars, heatmaps and dual axes](visualizations.md) use **Expand**
to make more room for dates. On grouped advanced charts **Choose groups**
supports up to six selections. Use Up and Down on a heatmap to change rows.
On dual-axis charts look at the unit next to each metric before comparing trends.

Move the pointer over a line or bar to compare values in the same period. Select a point to
keep the reading open and select it again to dismiss. With the chart focused, use Left and Right,
Home, End and Escape. Missing data is labelled separately from zero. The full table remains
available under **View values**, including groups outside the current view.

Short line names appear at the series ends when there is room. For crowded charts, the key
sits above the plotting area. Hover a key to highlight its series. Select it to toggle the
series or hold Shift while selecting to isolate it. Shift-select again to restore the group.
Browse sets of four series. To compare groups from different sets, open **Series**,
search for names, check two to four groups and choose **Compare selected**. Use
**Browse groups** to return to the original set. The choices apply to this view.

On narrow charts the range indicator shows which dates are visible. Dense bar charts
open with a shorter range to leave room for the patterns shown in the key. Use the
arrows to move between ranges, **+** and **−** to zoom, or **All** for the overview
(up to 4,000 buckets at a time). The values table still includes the whole result.
An ungrouped measure uses its unit on the axis. A single categorical bar series labels its
categories directly.

If both the page and widget apply filters, **Info** lists each one and their intersection.
If they exclude each other, the widget has no matching values. A missing sum stays missing.

### Reading longer histories in 2.2

Choose **Series** to isolate one visible line or restore the full group. Short endpoint labels remain on the plot.
When shortened category names would coincide, match each numbered tick to its full label above the plot.
On narrow plots large readings appear below the graph. Use **View values** to browse 100 observations per page.
Closing the table releases those rows. **Actions** → **Download CSV** still exports the full result.

New or edited KPI layouts need three columns and three rows. Other widgets need four columns and five rows.
Older undersized layouts open stacked so their contents remain readable. Resize them before saving.
