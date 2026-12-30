# Follow a weekly reading

The [example](../build/explore-demo.mjs) extends the isolated Engineering project
from the [SQL fixture](../src/Persistence/Demo/setup.sql). It publishes **Stability**
and **Service breakdown**. The gallery and browser tests build both dashboards from
scratch. The base SQL fixture itself keeps its original two dashboards across the
two projects.

## Publish the destination first

1. Add a table to **Service breakdown** using the release count, interval **total**
   and group **Service**. Under **Filters**, set **Linked filter** to **Team**.
   Apply the change. Link any other widgets that should follow the same selection.
2. On the table's **Display** tab choose **Highest value**, set the initial row count
   and optionally enable **Highlight increases and decreases**. Apply, save, preview
   and publish. Review the audience before publishing the comparison.
3. On **Stability**, add a weekly line chart grouped by **Team** from the same
   pinned schema. In **Display**, choose the published **Service breakdown** page
   under **Detail page**. Apply, save and publish. Test the link as a viewer.

The target must be published in the same project. A grouped source requires a
destination filter with the same field identifier. A different field named Team
will not qualify. Refresh the designer after publishing a new destination.
A destination can be a different page of the same dashboard.

## Inspect and return

- Tap a point or click the plot to pin its values. Choose **Details** beside the
  desired series. With the chart focused, use Left, Right, Home or End. Press
  Enter to focus the first action, Tab to move between actions and Enter to open
  the page. Escape closes the reading. The values table offers the same actions.
- A day, Monday-based week or month is clipped to the displayed period. Selecting
  the week of 14 February in a view starting on 16 February 2028 passes 16 February
  through 20 February, with 21 February as the exclusive end. Totals pass the whole
  period. The current date controls have day resolution, so hourly widgets do not
  offer detail links. Missing or empty groups have no group action.
- The destination receives compatible effective filters and the selected group.
  Fixed dates and local restrictions on its widgets still apply. The viewer
  checks the current publication and permissions when opening the destination.
  If a page disappears or its required filter changes, use **Back to source**.
  Browser Back restores the source period and pinned chart reading.
- The address contains the project, dashboard and page identifiers. Selections
  stay in the browser history entry. Copying that address or reloading opens
  the publication defaults. A data request carries the selected filters to
  the server. Avoid logging sensitive query strings. A linked filter is a
  viewing convenience. Project permissions and grants control access.

![A pinned week with actions for each visible team](screenshots/weekly-detail.png)

## Combine filters

Open a filter to choose up to 50 distinct values. Type to narrow the list,
move with the arrow keys and press Enter to toggle a value. Escape closes
the list. To include a value outside the list, type its exact text and
select **Use**. You can also type a single exact value directly.
Use **Apply filters** to apply dates and selections together. Use the ×
inside a field to clear it before applying, or **Reset filters** to restore
the dashboard defaults. The summary shows the applied date range and filters.

The dropdown can load values for the period from the linked metric, even
when the page has no chart grouped by that field. Signed-in readers can also see
configured choices on permitted dimensions. The anonymous catalog omits the
configured list. Exact values remain case sensitive. The picker matches search
text without regard to case. If the list is large, refine the search or enter
the desired value.

Values for one field match any selection. Different fields must all match.
For example, selecting Platform and Product on a tile fixed to Platform
returns only Platform. Selecting Product alone reports a filter conflict.
An empty period with compatible filters is reported separately. A widget
marked **filter off** ignores that page filter. Check the widget header for
fixed dates and local conditions, then open its information panel for the
effective query.

For REST, repeat the parameter, for example
`filter.team=Platform&filter.team=Product`. A comma inside a value stays literal.
For dashboard reads, use the field ID after `filter.` to disambiguate fields.
Single values remain in `filters` and alternatives appear in `anyOf`. The response
also preserves `pageFilters`, `pageAnyOf`, `localFilters` and `emptyIntersection`.
The original single-value MCP inputs are unchanged.

![A searchable team selection](screenshots/filter-selection.png)

## Read ranked groups

Choose the highest or lowest value, or the largest increase or decrease.
The initial limit is 1–100 groups. The count shows how many are visible out of
all current groups. **Show all groups** makes every returned group available,
with pagination for long results. **Actions** → **Download CSV** exports all authorized
rows including exact current and prior readings, dates and changes.

Each comparison uses the [previous period](goals.md) with the same filters
and local calendar. Change is current minus previous, expressed in percentage
points for percentages. A missing baseline remains **No comparison** and sorts
after available changes. Equal values are ordered by the raw group key,
independent of locale. Signed text remains visible when highlighting is off.
Ranking limits display only. Existing point limits still apply to the underlying
reads, including prior data.

![Service totals with the previous period and signed changes](screenshots/service-ranking.png)
