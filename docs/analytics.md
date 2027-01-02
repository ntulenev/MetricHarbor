# Analytics

## Statistical metrics

Choose a calculation under **Metrics → New metric**. Test it before saving. To
compare categories, choose a dimension under **Allowed dimensions** and group by
that dimension in a widget or the saved metric preview.

Calculations use the selected period, time zone and filters before grouping.
Changing the period recomputes from observations. A prepared field cannot
supply raw observations for statistical metrics.

| Aggregation | Inputs | Meaning |
| --- | --- | --- |
| `countDistinct` | `valueField` | Count distinct non-null scalar values. Text comparisons are case sensitive. |
| `median`, `p50`, `p75`, `p90`, `p95`, `p99` | Numeric `valueField` | Ignore missing values and interpolate at (count − 1) × fraction in sorted order. |
| `weightedAvg` | Numeric `valueField` and distinct `weightField` | Sum of products divided by sum of weights for complete pairs. Negative weights on complete pairs return `negative_weight`. |
| `countIf` | `condition`, no value field | Count matching observations. |
| `sumIf` | Numeric `valueField` and `condition` | Sum matching numeric observations. |
| `percentOfTotal` | Numeric `valueField` and unit `%` | Group sum as a percentage of the filtered bucket sum. Without grouping a nonzero sum gives 100%. |

Conditional counts and sums support the same additive charts as row counts
and sums. Use 100% stacked bars for percentages of a common total. Distinct
counts and quantiles cannot be added across groups.

Use `"condition":{"field":"region","equalsValue":"West"}` for a typed exact match.
No matches in an observed group give zero. No observations produce no point.
Missing measurements and zero denominators produce no numeric result.
Use the same keys with the REST metric editor and read a published version
through `query_metric` or `get_widget_data` on the client MCP endpoint.

## Time analysis

In the designer use Display to compare a KPI with the previous period or shift
the selected dates one week, one month or one year back. Whole calendar months
stay whole. For other ranges, offsets shift the first and last included dates,
clamping to the last valid day of the destination month. A one-day comparison
always covers one day. Periods may overlap if
the selected range is longer than the offset. Metric information lists the
actual comparison dates. Daily trend uses the same filters and snapshot, shows
first-to-last direction and leaves gaps between nonconsecutive readings.

For sums and row counts, including conditional versions, daily line, bar and table
widgets support 7, 30 and 90 calendar day moving averages. Each group starts at
the selected boundary. Only reported numeric buckets contribute to the mean.
Running totals also support weekly and monthly buckets. Neither transform
synthesizes data or combines separate groups. Use the widget CSV for the
transformed values. A query on the underlying metric returns the original values.

The reporting calendar includes selected ISO weekdays and excludes up to 366
unique holiday dates in the metric time zone before aggregation. It applies to
both comparison periods. Whole-month reporting, combined charts, paired axes
and drill-downs have restrictions to keep the selection consistent. In widget
JSON the optional analysis object accepts mode, sparkline, weekdays and holidays.

## Explore a published page

Click a chart point or pin it with Enter. Choose **Filter page** to narrow the
dates and any linked dimension, including synchronized fields. A fixed period
does not change page dates. Existing record and detail links remain available.
Use a selection chip to remove a filter, or **Undo filter** to step back through
up to 20 changes. The history lasts until you leave the page.

On standard charts, matching visible buckets are highlighted across charts
with the same time interval and time zone or the same category field. Use the
legend to isolate series, range controls to zoom long series and the expand
button for full screen where the browser supports it. Escape exits full screen.

While signed in, choose **Copy filtered link** to share the page with another
authorized reader. The address fragment contains dates and filter values.
Treat the URL as sensitive. When a sign-in is required, the portal keeps the
fragment in this tab’s session storage for the redirect, accepts it once on the
same page within ten minutes and checks the current filter choices. If storage
is disabled, reopen the link after signing in. A link does not grant
access, preserve a snapshot or share private notes. Changed or removed filter
bindings can invalidate it.

## Draft tools

Enable **Live preview** in Widget properties to apply valid field changes after
editing. Leave it off to apply several interdependent settings together. Both
flows change only the unsaved draft. Undo and redo retain up to 30 changes in
this editing session. Save draft and Publish still require explicit actions.

Duplicate a page from the tree or a section from Section tools. Record links
follow copied tables within the selection. **Align widgets** packs rows in
reading order without resizing charts. **Save widget preset** keeps a named
configuration in memory until leaving the designer. Insert it from Section tools
on any page of the draft. Reconnect any record link and tab membership.

Filter coverage shows linked counts and the names of widgets that ignore each
filter. Viewer preview offers desktop, tablet and mobile canvas widths. It
keeps your current permissions and hides navigation and account actions.
After publishing, check the project in a private window with a viewer account.

## Interpret a reading

A running total stays partial after a missing numeric input in that group. A moving
average stays partial until the last affected day leaves its calendar window.
An observed day with only missing summands carries the warning without adding a
number to the average. A gap contributes no value. A measured zero counts normally.

Open **Info** for the selected widget. The flow shows available source information,
the metric version and its destination. On the Metrics page expand Details to
find published dashboards. Readers see only the information permitted by the
published metric projection. A source may be described as reported observations
when dataset names and input fields are unavailable.

Freshness compares the last delivery time with the metric freshness limit.
Coverage answers a separate question. It measures the percentage of scheduled
periods with at least one numeric result after filtering, across all groups.
Zero counts as observed. A missing or null result does not. This cannot tell
whether every individual source row arrived. A total alone has no period grid.
For KPIs, enable the daily trend to see daily coverage. Partial weeks start on
Monday and partial months on the first. Calendar exclusions remove a bucket
only if no included day remains. Local hours follow the source time zone.
The dialog skips coverage for ranges beyond 30,000 hours on hourly charts or
30,000 days on coarser charts to keep the reader responsive.

The unusual readings list uses the first and third interpolated quartiles of
each group in the selected range. A value more than 1.5 interquartile ranges
below or above these quartiles is flagged for review. The calculation requires
eight numeric values in a group and skips cumulative series. It cannot infer
seasonality, explain an incident or alter a reading. The lists show the first
20 examples. Narrow the date range to inspect further.

Use **Display → When no values are available** to show the reason, a compact
message or suggestions. The optional JSON field `emptyDisplay` is `compact`
or `guidance`. Omit it for the default explanation. No option fabricates zero.
