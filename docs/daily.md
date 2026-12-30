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
- **Save view** remembers the applied period and filters per page. Use Reset filters to return to the publication
  defaults and Forget view to remove the saved selection.
- On **Dashboards**, select **Favorite** to move a dashboard to the top and add it to
  the **Favorites** list. Select **Favorited** to remove it. Favorites belong to the signed-in account
  and project in this browser profile. Avoid shared browser profiles for sensitive filters.
- **Details** on a chart shows its binding, effective filters and provenance. Download exports the returned
  points only. Import as text to keep exact decimal strings and quoted spreadsheet-safe values.
  For additive metrics compare the sum of the displayed groups with a supplied reference sum and threshold.
  The personal comparison is rounded for display and never changes the reported observations.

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

**Details** lists the page and local filters, shows their intersection and offers CSV export.
When comparing sums, choose a manual reference or a sum metric in the same time zone.
A reference metric uses the displayed dates and its own optional dimension filter. A missing
sum stays missing and division by zero is undefined.

### Reading longer histories in 2.2

Choose **Series** to isolate one visible line or restore the full group. Short endpoint labels remain on the plot.
When shortened category names would coincide, match each numbered tick to its full label above the plot.
On narrow plots large readings appear below the graph. Use **View values** to browse 100 observations per page.
Closing the table releases those rows. **Details** still offers the full download. A comparison requires sums
in the same unit and time zone. The reference filter is independent and appears alongside the result.

New or edited KPI layouts need three columns and three rows. Other widgets need four columns and five rows.
Older undersized layouts open stacked so their contents remain readable. Resize them before saving.
