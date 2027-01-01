# MetricHarbor 3.3.0-rc.1

This candidate guides a team from a CSV sample to a published dashboard. Start at
**Project setup** in an active project, or continue using the individual editors.
[Try the walkthrough](getting-started.md#try-it) with the synthetic workspace.
[3.2.0](release-3.2.md) remains the stable release.

## What changed

| Phase | Result | Boundary |
| --- | --- | --- |
| Project setup | Administrators and editors see five tasks calculated from current project data. Reopen or refresh the checklist after a handoff. | Progress applies to the whole project. Check that the chosen source, metric and dashboard belong together. |
| CSV suggestions | Choose the timestamp and review suggested text, number, date and Boolean fields. Leading zeroes in identifiers survive. | Suggestions use up to 100 complete rows within 128 KiB. Choose the file again for full import validation. |
| Metric builder | Test a period, filter and breakdown before saving. Additive totals show the exact calculation for two to five measured groups. | Dates and filters apply only to the preview. The table shows up to 50 groups. Averages, ratios and distinct counts have no combined sum. |
| Starter dashboard | Pin a metric version and a dimension. Preview the KPI, daily trend, bar chart and detail table together. | The template service creates an editable draft. Readers keep the existing publication until an editor publishes. |
| Integration checks | Administrators can see matching grants and prepare REST and Client MCP queries for a published metric. | The portal reads as the signed-in person. Use the [service access instructions](access.md#check-service-access) to test separate credentials with real clients. |

## Compatibility

The application and Helm chart use 3.3.0-rc.1. Schema 030, service profiles,
REST contracts and MCP tools are unchanged. Existing dashboards stay in place.
The setup guide stores no raw samples, progress flags or service tokens.
The optional integration step requires a project administrator and a published metric.

## Verification

Type checking, 189 .NET tests, 222 client tests and all four standard integration
workflows passed with synthetic data and disposable databases. One focused browser
regression covered the initial setup checklist during the first phase.
The dashboard regression creates drafts in two projects with different units, moves
a chart and checks that its metric version and scoped filter survive reloading.
It also confirms that the saved draft leaves the published dashboard unchanged.

The store fixture checks 12 and 8 orders across two regions. The filtered dashboard
KPI, REST request and Client MCP query must all return 20 orders. The test replays
a batch, rejects reader writes and revokes the writer while the reader stays active.

Performance, deployment and full browser coverage remain outside this run.
Before promoting the candidate, check the handoff from an administrator to an editor,
the date and field controls, both draft pages and the published drill-down on a narrow
screen. The [roadmap](roadmap-4.0.md) covers follow-up work.
