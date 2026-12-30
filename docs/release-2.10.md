# MetricHarbor 2.10.0-rc.1

The [chart guide](visualizations.md) walks through a synthetic dashboard
with store contributions, a heatmap and a comparison of orders and revenue.

## Changes

- `feature/stacked-bars` adds dated grouped sums and row counts. Positive
  and negative contributions stack separately. Missing readings and partial
  selections have explicit indicators.
- `feature/heatmaps` adds a time-by-group grid. The color scale stays fixed
  across windows. Missing, zero and negative values have distinct marks.
- `feature/dual-axis` adds synchronized time series with separate units,
  aligned zero and two pinned versions. Review, publication, service grants,
  source changes and template mapping account for the second metric.
- `feature/chart-interaction` adds an expanded reading view and consistent
  legend selection. A table, keyboard controls and pinned readings provide
  alternatives to hover. See [the chart controls](visualizations.md#read-the-values).

## Upgrade and rollback

1. Stop writers and retain a consistent backup, keys and previous binaries.
   See [deployment and recovery](deployment.md). The ledger remains at 024.
   A 2.9 installation needs no additional database migration.
2. Deploy matching portal assets and server binaries. Update design editors
   and template importers to preserve the new types and optional fields.
   Existing dashboards without the new types keep their reading order.
3. [Page by reading](api.md#advanced-charts) with up to 16 readings per
   request. Include both axes in the count, even when they straddle windows.
   Check scoped integrations and publication audiences before sharing.
4. Check the version label, open an earlier dashboard and run the
   [synthetic walkthrough](visualizations.md#try-it-with-the-sql-demo).
   Review exports, filters, keyboard controls and a missing bucket.
5. For rollback, isolate the installation and preserve the current state.
   Earlier binaries cannot interpret the new chart types or enforce the
   second binding. Restore the pre-upgrade snapshot with its matching
   binaries and keys. Reconcile later changes before reopening access.

## Local verification

The [routine checks](implementation.md#current-default) cover 109 .NET tests,
86 client tests and three disposable integration workflows. The proposal
workflow checks refusal of unpublished secondary metrics, review, adoption,
publication, paging, anonymous reading and scoped MCP access. Additional
checks cover client types, REST and MCP contracts, data changes and rollback.
The [geometry test](../tests/client/advanced-plot.test.js) covers 24 combinations
of chart type, available width and series visibility.

No browser, visual accessibility, performance, deployment, historical upgrade
or recovery rehearsals were run for this candidate. Independent site acceptance
and stable promotion remain open. No latency improvement is claimed.
