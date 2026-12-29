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
