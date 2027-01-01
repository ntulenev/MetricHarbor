# MetricHarbor 3.3.0

This release guides a team from a CSV sample to a published dashboard. Start at
**Project setup** in an active project, or continue using the individual editors.
[Try the walkthrough](getting-started.md#try-it) with the synthetic workspace.

## What changed

| Phase | Result | Boundary |
| --- | --- | --- |
| Project setup | Administrators and editors see five tasks calculated from current project data. Reopen or refresh the checklist after a handoff. | Progress applies to the whole project. Check that the chosen source, metric and dashboard belong together. |
| CSV suggestions | Choose the timestamp and review suggested text, number, date and Boolean fields. Leading zeroes in identifiers survive. | Suggestions use up to 100 complete rows within 128 KiB. Choose the file again for full import validation. |
| Metric builder | Test a period, filter and breakdown before saving. Additive totals show the exact calculation for two to five measured groups. | Dates and filters apply only to the preview. The table shows up to 50 groups. Averages, ratios and distinct counts have no combined sum. |
| Starter dashboard | Pin a metric version and a dimension. Preview the KPI, daily trend, bar chart and detail table together. | The template service creates an editable draft. Readers keep the existing publication until an editor publishes. |
| Integration checks | Administrators can see matching grants and prepare REST and Client MCP queries for a published metric. | The portal reads as the signed-in person. Use the [service access instructions](access.md#check-service-access) to test separate credentials with real clients. |

## Compatibility

The application and Helm chart use 3.3.0. Schema 030, service profiles,
REST contracts and MCP tools are unchanged. Existing dashboards stay in place.
The setup guide stores no raw samples, progress flags or service tokens.
The optional integration step requires a project administrator and a published metric.

## Changes since RC.1

- The import step opens the only active dataset directly. The mapping can recover the observation date from matching fields, including reordered headings. An explicit setting handles [blank optional values](migrations.md#propose-a-dataset-from-a-file). Adding or removing a field resets the review confirmation.
- Changing the source clears previous filter values. Empty preview dates no longer block a separate save. A guided metric explains which dimension the starter needs.
- Changing the metric keeps a custom dashboard name. Long dimension names fit the 160-character title limit. Nerpa follows the starter and service access screens.

## Stable verification

Type checking, 189 .NET tests, 225 client tests and all four standard integration
workflows passed. The service access regression locates the published metric
version and its linked KPI independently of dashboard ordering.

The [guided setup regression](../tests/guided-setup.mjs) exercises the administrator,
editor and reader roles on one disposable project. It checks validation, staging,
replay, publication, a scoped filter, a linked detail page and a correction.

## RC.1 verification

Type checking, 189 .NET tests, 222 client tests and all four standard integration
workflows passed with synthetic data and disposable databases. One focused browser
regression covered the initial setup checklist during the first phase.
The dashboard regression creates drafts in two projects with different units, moves
a chart and checks that its metric version and scoped filter survive reloading.
It also confirms that the saved draft leaves the published dashboard unchanged.

The store fixture checks 12 and 8 orders across two regions. The filtered dashboard
KPI, REST request and Client MCP query must all return 20 orders. The test replays
a batch, rejects reader writes and revokes the writer while the reader stays active.

Performance, deployment and full browser coverage remain outside the routine checks.
The narrow-screen walkthrough of the complete workflow is still open.
The [roadmap](roadmap-4.0.md) covers follow-up work.
