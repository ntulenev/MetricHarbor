# MetricHarbor 2.11.0-rc.2

## RC.2 corrections

- The designer reports partial filter coverage. Optional whole months keep monthly reports
  meaningful across partial dates. Fixed dates and unfiltered cards carry scope labels.
- Combined charts check groups, time zones, grain and additive operations. Review older
  stacks of averages and matrices with percentage totals before republishing.
- Record tables must accept the point's grouping, dates and filters. Check existing links
  in viewer preview. Move or remove links before moving a table to another page.
- Metric preview accepts multiple dimensions and values. The client MCP endpoint accepts
  strings or arrays. Routine regression checks compare the REST and MCP schemas and readings.

## Changes

- Editors can build [compact reports](report-layouts.md) with chart tabs,
  linked filters, collapsible sections, optional record tables and calendar
  shortcuts. Report layouts travel through dashboard templates and proposals.
- Report charts include percentage stacks, availability scales, rings,
  labeled bars and calendar quarters. Readers can switch between related
  charts and inspect records without leaving the report.
- [Workspace links](api.md#workspace-links) use readable project and page names.
  Existing identifier bookmarks still work. Renaming a page can change its path.
- [Reader controls](daily.md) separate metric information, private comparisons
  and CSV export. Favorites are local to the account, project and browser.
  Metric previews open over the catalog and start with the last three complete
  months. They use independent dates and filters.

## Upgrade and rollback

1. Stop writers and retain a consistent backup, application keys and the previous
   binaries. Follow the [deployment guide](deployment.md). The migration ledger
   stays at 024 for installations upgrading from 2.10.
2. Deploy matching portal assets and server binaries. Forward workspace paths
   to the application. Check the version label, an existing bookmark and a
   direct page reload. Update external editors to preserve the new layout fields.
3. Open an existing dashboard as a reader. Check a metric's period and filters
   against its preview. Review the intended publication audience before sharing.
4. To roll back, isolate the installation and preserve any later changes.
   Earlier versions do not understand all new layout and chart settings.
   Restore the pre-upgrade backup with matching binaries and keys and reconcile
   newer changes before reopening access.

## Verification scope

This candidate uses the [routine unit and regression checks](implementation.md#current-default).
They cover the client, domain and host, plus disposable demo, quality and proposal
workflows. The release version check compares the application and Helm versions.
Full browser automation, performance measurements, installation upgrade and
recovery rehearsals, and independent site acceptance remain outside this pass.
