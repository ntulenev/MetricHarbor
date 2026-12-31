# Report layouts

Open **Pages** in the designer to switch or reorder pages. Collapse it for a wider canvas. In **Page settings**, editors can turn on **Compact report** for each page. Set a short description, choose a start page and save a default period. The viewer can select the current month to date, the previous complete month, three or six complete months, or a custom range. Month shortcuts use the first reading's reporting time zone. The range shown beside Filters includes the last displayed day. The date form and API use an exclusive end.

## Show detail on demand

1. Put record tables into their own sections. Choose **Record tables** under Visibility. Set the page's record control to Hidden by default or Shown by default. Keep summary tables in Always visible sections. Set independent disclosures to Collapsible.
2. Select a chart, open Display and choose a same-page **Open record table** destination. The viewer can select a reading and open its records without leaving the report. Bind compatible filters on the record table. The dashboard can still use detail pages for other destinations.
3. On Filters, select a linked field and optional additional fields. Field identities must belong to the pinned schema and be permitted dimensions. Two fields with the same label can refer to distinct data. Multiple selected values for a field are alternatives. Selections on separate fields intersect. Local restrictions remain in force. Turn on **Share filters with matching field keys** only when matching keys have the same meaning. The viewer groups fields by key, type, permitted values and current selection, then applies the selection to each linked identity. Existing conflicting selections remain separate until reset.
4. For a planning page, assign a year to each year-specific section and set fixed periods on its charts. Unassigned sections stay visible across years. The year chooser selects sections and leaves the underlying metric definitions unchanged.
5. The viewer remembers disclosures and chart selections in session storage for the account and page. Hiding data changes its presentation only. The project and metric permissions still govern every read.

## Group charts

Add at least two charts to a section and choose **Group as tabs**. Select the members. Specify a heading, optional help, unique labels, order and default. Each section can have one group. Use additional sections for additional groups. Each source chart retains its original rectangle for editing. Readers see a shared rectangle at the topmost member position. Keep the alternative positions below other visible charts. Ungroup to move or remove members.

Tab, arrow keys, Home and End work on the tab list. Switching a tab keeps the dates and filters. **View values** exposes the underlying readings. The report CSV includes visible source readings by default. Members can explicitly include alternate tabs and record sections for the selected year. A quarterly chart uses monthly source rows in this export.

Use the same editor to combine grouped total bars or ungrouped series with matching intervals into a comparison matrix, grouped bars or category stacks. Pick a common group, matching dates and comparable units. Matching labels align across columns. A missing group stays blank. Sort a matrix by its column headings. Select **Sum matrix columns** only for sums or row counts. Stacks have the same restriction. Use grouped bars to compare averages.
The **Series details and CSV** disclosure shows each series’ freshness and actions. Totals appear after the final row.

On a table grouped by a structured label, use **Record column names** to give two to eight parts their own headers. For example, enter `Code | Description` for `R-12 · Work item`. The separator is a middle dot surrounded by spaces. The last column preserves remaining text. Sort unranked tables by their headers. This uses only the already published group label.

Use aggregated, approved fields only. These views confer no raw dataset access.

## Choose a display

| Option | Required source |
| --- | --- |
| Featured KPI and caption | Set in Display. Treat captions, panel help and subtitles as visible to the dashboard audience. |
| Labeled bars | A nonnegative ungrouped reading per period. Sparse labels appear where space permits. |
| 100% stacked bars | Grouped sums, row counts or Percent of total. The latter uses one filtered denominator per period. Use grouped bars for independent rates. |
| Availability | Ungrouped percentages on a logarithmic scale capped at six nines. Inspect the bar for the original percentage. |
| Ring | Grouped totals from nonnegative sums or counts. Zero groups remain in the key and View values. |
| Calendar quarters | Monthly sums or counts combined by calendar year and quarter. Partial quarters cover only the requested dates. |

## Storage and automation

Page fields are `compact`, `subtitle`, `syncFilters` and `tables` (hidden or shown). Section fields are `visibility` (records or collapsed), `year` and `panel`. A panel has a title, defaultTab, optional help and optional mode (matrix, grouped or stack). The optional `totals` flag applies to matrices. The widgets' tab labels define membership in document order. Omit the mode to show tabs.

Widget options include `featured`, `caption`, `tab`, `filters`, `columns` and `record`. Dashboard JSON uses stable field and widget IDs. Templates use portable dimension keys and a zero-based record index in template order. The scoped proposal format uses dimension keys and a zero-based record index on the proposed page. The proposal's existing single section, authorization, review and size limits apply. Display types include `ring`, `shareBar`, `availability`, `quarterBar` and `labelBar`. Old designs without these settings retain their original presentation.

Use **Preview as viewer** to check the draft layout before publishing. The preview uses the editor’s session and hides navigation and account actions. After publication, open the project dashboards link in a private window, sign in as a viewer and check access and report actions. Measure changes with synthetic examples including sparse data, differing groups, mixed units, empty records, duplicate tab labels and a hidden secondary axis.

## Calendar and filter coverage

Choose **Filters → Include whole months for monthly data** for reports delivered as
monthly observations. A selection beginning on February 15 and ending on March 1
(exclusive) reads all of February. Set `wholeMonths` on total or month widgets only.
Fixed ranges must use month boundaries in this mode. Keep event data on precise dates.
An empty period with no observations has no measured value. Only a reported zero is zero.

Coverage counts include hidden and alternate widgets. An **Unfiltered** label means that
dimension does not constrain the reading. For a record link, use a table on the same
page with no fixed dates. Bind the chart dimensions, including its grouped field and
local filters, to the table. Use identical field identities and compatible calendar
settings. Preview the selected point before publication.
