# Choosing and reading charts

## Start with the question

| Question | Designer choice | Data needed |
| --- | --- | --- |
| Which groups contributed to a total each day? | **Stacked bars** | A sum or row count, a time interval and a group |
| Where do high values, zeros and gaps cluster? | **Heatmap** | A time interval and a group. Each row represents one group |
| Did two quantities with different units change together? | **Dual axis** | Two distinct versioned metrics with different units and the same reporting time zone. Leave grouping off |
| Which of two series has a larger value in the same unit? | **Line** or **Bar** | One metric grouped by the dimension of interest |

Use day, week, month or hour where the source supports that interval.
The server checks each metric's calculation and dimensions. For a prepared
value, choose a grouping and interval that leave one reading per bucket.
Use a KPI or a conventional line or bar chart for a single target.

## Try it with the SQL demo

1. Load the [synthetic projects](getting-started.md#load-the-demo-with-sql).
   Open **Online Store** with editing access. Create a dashboard or edit a
   draft. Set the period from 23 February 2028 until 1 March 2028, exclusive.
2. Select an Orders widget. In **Data**, choose **Stacked bars**, day and
   Store. Apply the changes. Inspect a date and select a store in the key.
   The remaining stack is labeled partial. Restore both groups.
3. On another widget, choose **Heatmap** with the same bindings. Move between
   stores with Up and Down. Check the same date against **View values**.
4. For a third widget choose Orders, **Dual axis**, day and Revenue on the
   right. Apply and preview. Compare orders on the left with credits on the
   right. Review both version numbers before publishing.

The demo illustrates the controls. Counts of orders and revenue can move
together even when order size changes. A crossing of the lines has no numeric
meaning because the units differ.

## Read the values

- The key has its own space outside the plot. Select an entry to hide or
  restore it. Shift-select isolates one series. Repeating the action restores
  the selection. Hiding the last visible series restores all selected entries.
- Advanced grouped charts display up to six groups. **Choose groups** searches
  across the full result. Remove a selected name to free a slot. The caption
  counts the visible groups. The values table retains the full response.
- Hover or tap to inspect a period. Focus the plot and use Left and Right.
  Home and End reach the boundaries of the current window. On a heatmap use
  Up and Down for rows. Click, tap or press Enter to pin. Escape clears a
  reading. **Expand** opens the chart in a larger dialog.
- The range controls move through the returned history. Zoom centers on the
  selected period when pinned. **View values** gives a paginated table for
  checking precise readings, including dates missing on just one axis.
- Stacked bars accumulate positive and negative values on opposite sides
  of zero. A dash underneath flags an absent segment. A dot marks a complete
  column of zeros. A filtered stack describes only the visible groups.
- Heatmaps use one intensity scale across the whole result, including groups
  temporarily hidden. A minus marks negative readings, a dot marks zero and
  hatching marks a missing reading. Row numbers match the full labels above.
- Dual-axis lines use independent scales with a shared zero. A solid line
  with circles uses the left axis. A dashed line with squares uses the right.
  Each keeps its scale during zoom and isolation. Gaps interrupt the line.
  Use the labeled values to compare dates. Each axis has its own metric
  information and export. Sharing a trend does not establish a cause.

## Reading special charts

**Labeled bars**, **100% stacked bars**, **Availability** and advanced charts
use the reporting calendar. Scheduled dates without observations remain visible.
An excluded holiday or weekday does not introduce a gap. On hourly charts a
daylight-saving skip is excluded and repeated local hours share a bucket.
**Include missing periods** in the values table shows gaps alongside returned
values, one page at a time. Quarterly bars combine the monthly source rows
using decimal amounts. The values table and downloads retain those source rows.

Build **100% stacked bars** from grouped sums, counts or **Percent of total**.
For example, 3 of 5 and 40 of 100 describe independent rates. They happen to
add to 100%, but the overall rate is 43 of 105. Existing ratio-of-sums
publications display grouped bars. Switch those widgets to **Bar** before
saving or republishing.

Select a column to see every category in its key. Use arrow keys to change
periods and Tab to reach the categories. Focus or tap a name to highlight
its segments, even when a share is smaller than one pixel. Press Escape to
clear a pinned selection. Patterns distinguish repeated colors. A dash means
there is no numeric reading. A zero marks a measured total of zero, where a
percentage cannot be calculated. Missing and empty dimension values use **(Missing)**
and **(Empty)**. A real category with the same spelling appears in quotes.
Metric and dashboard CSV downloads keep the original label and add **Group
state** to distinguish ungrouped, missing, empty and populated values.

For a **Ring**, hover a slice or focus its key to read the category, amount,
unit and share together. The slice thickens and the corresponding key is
outlined, even when two slices share a color. Click or tap to pin. Use the
key again or press Escape to clear. Both the key and the values table
include zero amounts. The key counts how many categories have visible slices.

**Availability** shows a logarithmic scale. Each step reduces the remaining
unavailability tenfold, from 10% to 1% to 0.1% and so on. Heights stop at six
nines (99.9999%). A diamond marks exactly 100%. Hover, focus or tap a bar for
the full measured percentage. Values outside 0–100% stay in **View values**.

Whole counts use integer tick steps. When dual axes compare counts with rates,
the fractional side keeps its independent scale. Advanced charts keep the year
on monthly ticks and on dates spanning different years.

## Publish and reuse

A dual-axis widget has one layout and time range. Dimension filters must
resolve to the same field on both metrics. For sources without a common
field, use the date range. Dual-axis widgets do not have a detail link.
Chart events follow [the existing audience rules](dashboard-context.md).
A dual-axis event applies to the whole time bucket.

Review both datasets before publishing on a project with anonymous viewing.
A scoped service needs access to both. A template carries two requirements
and binds them to destination versions, with fresh reading IDs.
[REST clients](api.md#advanced-charts) use IDs. [Assisted proposals](proposals.md#try-a-design)
request published keys and versions and require human review.
