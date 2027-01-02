# Goals and comparisons

## Publish a shared target

1. Open **Metrics** and choose **Revise** on a duration metric measured in hours.
   Under **Target**, choose **At most** and enter `4`. Open **Test before saving**
   and select a range containing readings. Save the metric to create a new revision.
2. In the dashboard designer, choose the new revision under **Data**, set the widget
   to KPI and apply. Under **Display**, enable **Show target** and apply. Preview as
   a viewer, save the draft and publish after checking the audience.
3. At four hours the target is met. A reading above four misses. An empty result
   has no status. **Details** shows the exact reading used before display rounding.
   The target, direction and verdict travel with the values download.

Earlier publications keep the old metric revision. To reverse a change, restore the
earlier publication as a draft, preview and republish. To retire a target, revise
the metric with **No target** and a blank value. Switch the intended widgets to
that version. Selecting a different version clears the previous display choice.
Personal comparisons and private notes remain independent.

A partial sum shows the known subtotal. Its target is undetermined. A missing numeric
input also interrupts an alert streak without resolving an open incident. Correct the
input and recheck the closed day. An observed zero is a valid measurement.

### API and access

Use the existing metric create, revision and preview operations. Supply a
`goal` object such as `{"direction":"atMost","target":"4.00"}`. The two inclusive
directions are `atMost` and `atLeast`. The threshold is a plain decimal string
with at most 28 digits, in the unit of its metric. An omitted or null goal means
no target on the new revision. A widget opts in with `showGoal: true` and must
pin a revision with a goal. Existing saved definitions need no migration.

An authorized reader of a published metric can inspect its target through REST
or Client MCP. Widget reads include a target only when enabled. Anonymous metric
catalog and direct metric reads omit the goal. The published widget controls what
visitors see. The nullable `goalMet` field describes a single total. An absent
verdict is never a failure. No grant acquires edit or publication rights.

Both operands need complete inputs. When a previous period has missing summands,
the earlier subtotal remains visible with a warning and the change is withheld.
A new report containing that baseline requires review. Older saved reports can
lack this evidence. Personal comparisons also require complete widget and reference totals.

## Compare a KPI with its preceding period

Under **Display**, enable **Compare with previous period** on a KPI, apply and
preview. Only selected cards request a second reading. The prior period follows
the widget's actual date range and restrictions. For one or more full months
starting on the first, the comparison uses the preceding whole months. All other
selections use the same number of preceding local calendar days. For example,
March 2028 compares with all 29 days of February. March 1–10 compares with the
previous ten days. The two ranges meet at midnight in the dataset reporting zone,
including when a clock change makes a day shorter or longer.

Open **Details** for the exact readings and both exclusive cutoffs. The card
uses the same delivery and freshness metadata for both periods. A change from
93% to 90% is −3 percentage points (pp). For other units the relative change
uses the magnitude of the prior value. A zero baseline yields only an absolute
change. Missing values never become zero.

Set `comparePrevious: true` on a KPI to include `previous` in the widget and
combined page response. Client MCP returns the same comparison on
`get_widget_data`. The current and previous readings share one authorized
snapshot. CSV includes both ranges and the unrounded changes.

## Define a rate

Choose an ordinary numeric **Value field** as the numerator and select
**Ratio of sums (%)**. Pick a different ordinary numeric **Denominator field**
from the same dataset. The unit is fixed to `%`. The preview shows the summed
inputs, the number of excluded rows and the status of an optional percentage goal.

For two routes with 1 of 2 and 8 of 8 deliveries on time, the result is 9 of 10,
or 90%. Every filter applies to both inputs before grouping. A row missing either
number contributes to neither sum. A missing or zero denominator has no result.
Zero on-time deliveries out of five gives 0%. Prepared fields cannot be combined
into a new rate. Choose decimal places for display. Targets use the underlying
decimal reading.

For REST, use `aggregation: "ratioOfSums"`, `valueField: "within"`,
`denominatorField: "total"` and `unit: "%"` with the usual metric fields.
A returned point includes `rate.numerator`, `rate.denominator` (exact decimal
strings or null) and `rate.excluded` (a count). The same fields appear in Client
MCP. Choose **Actions** → **Download CSV** to review each group's inputs and exclusions.

## Read a target on a chart

Choose a metric revision with a target and enable **Show target** in the widget's
**Display** tab. On line and bar charts a patterned rule crosses the plot, with
its full label in a separate row. A target outside the observations extends the
scale. The target stays fixed when paging or hiding a series. A target on a
grouped chart applies independently to each displayed group and time bucket.

Hover, tap or focus the chart and use the arrow keys to inspect readings.
**Home** and **End** jump to the ends of the window, and **Escape** clears the
reading. **Gap** is the actual reading minus the target. For a maximum of
four hours, a gap of −1 means the goal was met. Status words work without color.
Open **View values** for the target, status and signed gap alongside each value.
A table widget shows these columns directly. Downloads include the same columns.

Before publishing to a public project review all enabled targets, comparison
periods and paired totals. Published widgets reveal that information to visitors.
