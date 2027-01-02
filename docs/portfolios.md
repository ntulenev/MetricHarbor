# Read a project portfolio

Choose **Projects → Project portfolio** as a signed-in member. Use the checkboxes
to pick up to five projects. For each, choose a published metric version and the
dashboard that publishes it. The same key can mean releases on one dashboard and
orders on another. Check **Definition** and follow the publication link for context.

When projects share a name, use the displayed project path to tell them apart.
If a weighted average has a negative weight, ask the lead to check the source value.
Retry without that project to inspect the remaining readings. Confirm disjoint populations
again before combining the new selection.

Choose a start date and an exclusive end date. For February 2028, enter
2028-02-01 and 2028-03-01. The default is the 90 days preceding the current UTC
date. Dates are evaluated at local midnight in each dataset. A range can include up to
731 days. **Compare readings** loads current totals and daily values. The daily
bars use a separate scale per project. For signed data, bars extend left for negative values and right for positive values from a central zero. A dashed span groups consecutive dates without observations. A date with observations and a null result shows **No value**. A zero is an actual reading. Use the exact labels for comparisons across projects.

Use the owner’s published description in **Definition** to check the population.
For a conditional count or sum, describe which events qualify when authoring
the metric. For a weighted average, name the weight and measure. For a ratio,
describe both quantities. Readers can inspect paired totals and exclusions.
Confirm any missing details with the lead before attesting to disjoint data.

## When a combined reading makes sense

By default, the portal shows separate readings. Only confirm disjoint populations
if you know the same event cannot occur in more than one selected source. For
example, regional ledgers with mutually exclusive assignments may qualify. Teams
that both report the same release do not. The portal cannot establish this from
aggregate values.

The combined result requires the same published metric key, version, name,
description, precision, dataset code, schema field meanings, grain, reporting zone,
unit, aggregation, conditions and dimensions. Each project must have a delivery,
pass its freshness check and have a nonmissing value for each local day.
A weekly or monthly feed with only one observation per period can still be
compared side by side. Missing dates do not contribute zeros.

The reader response includes `qualityState` and `monitoredFrom`. A value of
`off` means no active rule and `not_due` means the range has no due period.
Both allow the other compatibility checks to proceed. Only `verified` confirms
an assessed due interval. The legacy `qualityVerified` flag indicates whether
this check allows combination. An interval marked `unchecked` predates the
current monitoring scope. Shorten it or have the project administrator
[queue the earlier periods](quality.md#set-a-reporting-rule). `pending` and
`incomplete` also withhold the aggregate until the lead resolves outstanding work.

For datasets with reporting rules, each overlapping due period under the current
rule must have completed its checks. An open or acknowledged issue, a pending
recheck or a missed check leaves the reading provisional. The API sets
`qualityVerified` to false on affected rows and withholds a compatible combined
reading with reason `quality`. A lead can inspect the issue, repair the delivery and
run **Check now** in the Quality inbox. Readers can compare the results again after
the check completes. Periods outside the comparison and future deadlines do not
block a combined reading.

Only row counts and sums, including conditional versions, with recognized quantity
units can be added. The allowlist uses the published unit after trimming and
case folding. It includes `items`, `events`, `orders`, `releases`, `tasks`,
`requests`, `incidents`, `cases`, `tickets`, `records`, `rows`, `changes`,
`units`, `count`, `bytes`, `kb`, `mb`, `gb`, `seconds`, `minutes`, `hours`,
`days`, `usd`, `eur` and `gbp`. Both sources must still use identical unit text.
Unclassified units stay separate. Do not relabel a rate to enable addition. Rates use the sum of paired numerators divided
by the sum of paired denominators, multiplied by 100. Individual rates use complete pairs.
The project card and daily trend show how many incomplete pairs were excluded.
A day with no complete pairs or a zero denominator has no rate. A zero numerator
with a nonzero denominator is a measured zero. Incomplete pairs, unavailable
daily rates and a zero combined denominator prevent a combined result. Plain percentages, prepared readings and
percentiles stay separate. Use the published dashboard for grouped shares.
The comparison covers all groups and all local dates in the interval.
A sum that skips a missing numeric input carries `missingInputs` even when its reporting window is verified.
The individual sum remains available with a warning. A combined result is withheld with reason
`missing_inputs` when daily coverage otherwise passes. Conditional sums check only matching rows.
Zero is a measured value. Define mandatory inputs as required fields where possible.

Prepared values require exactly one measurement per ungrouped output bucket. When that fails,
HTTP 422 `incompatible_grain` identifies the one-based selection in `errors[0].row` after
all access and publication checks. Open the published dashboard or explicitly retry without
that selection. The server never returns a partial comparison.
The portfolio uses the base measure across all groups and dates. It excludes
widget selections, dashboard filters and custom business calendars. Source links
prefer a visible, unrestricted reading. Check the note above the link for any
calendar exclusions, local filters, date overrides, time calculations or grouped
values. It also identifies the relevant chart tab, planning year or hidden section.
These settings can cause the dashboard to show different values for the same dates.

## Access and refresh

The portfolio directory requires active membership. A portal administrator
without membership can manage project access elsewhere and cannot see readings here.
Service tokens, demo access and public links cannot open a portfolio.
Refresh membership to recheck selected versions. When the tab is hidden, the
portal clears readings. On return it checks membership and publication pins
before restoring choices. An unavailable pin rejects the whole comparison.
No portfolio readings or selections are written to browser storage. A source
link opens the matching page in a separate tab under its current permissions.
The link carries the compared dates and publication revision. Personal defaults
are skipped. Review any fixed dates, whole months or local filters flagged next
to the link. A changed publication pauses the selection. If two boards have
the same display name, their labels include a short board identifier.
Returning from a hidden tab rechecks the selections. Review the dates and confirm
disjoint populations again before combining. Comparisons accept 1 to 731 days,
with an exclusive end date.

## API

Use the signed-in member's normal [REST authentication](api.md).
`GET /api/v1/portfolio?cursor=0&limit=50` lists member projects. Ignore archived
entries. Find live versions and dashboards through each project's
`metric-discovery` endpoint. Submit the selections to
`POST /api/v1/portfolio/read`. For example, replace the illustrative identifiers
with IDs returned to this member.

```json
{
  "from": "2028-02-01",
  "to": "2028-03-01",
  "disjoint": false,
  "selections": [
    {
      "project": "00000000-0000-4000-8000-000000000001",
      "dashboard": "00000000-0000-4000-8000-000000000002",
      "key": "volume",
      "version": 1
    }
  ]
}
```

The read route accepts only the JSON body. Query parameters, including
`filter.*` and `interval`, return HTTP 400. The request and each selection reject unsupported fields with HTTP 400
`invalid_request`. Omit dashboard filter fields. The comparison covers all groups.

The read uses a single repeatable-read snapshot. Each row carries the pin, current
publication revision, reader definition, total and daily series. Inspect
`combined.reason` when `combined.reading` is absent. HTTP 404 requires a new
membership and publication lookup. Never keep displaying the previous response.
