# Operating several projects

Open **Projects → Operations** for active projects where you are an administrator or editor.
Projects are checked in sequence on demand. A failed request produces an unavailable card.
Refresh after changing membership. Administrator-only checks cover full backup verification,
service expiry and edition retention. No service credentials are required for these checks.

**Operator inbox** shows current work and a rolling 24-hour or seven-day summary of failures.
Each notice links to a project action. Failed imports use the recent issues returned by Project
health. The summary includes the first 21 unresolved quality issues and most recent 21 proposals,
plus recent backup jobs. Open the linked inbox or history for older records. This is an in-app
view. Use the existing [monitor feed](quality.md) for off-site notifications.

## Bring a team online

1. Assign its lead as project administrator. For a repeatable structure, copy a configuration
   from Backups, verify and restore into a new private project. Inspect the mapping report.
2. Open **Project setup → Operator checklist** to reconcile datasets, owners, approved writers,
   windows and full backups. Issue a different service identity per project.
3. In **Project health**, set a reporting window per dataset. For monthly data use a calendar
   month, minimum row count and required teams on a text field. The first instant of the next
   month in dataset time ends the window. Extra weekdays advance the deadline by Monday–Friday
   dates, without a holiday calendar. Grace hours then advance by elapsed hours. For example,
   a Friday midnight boundary plus one weekday and eight hours is Monday at 08:00 on a
   normal clock day. The import interval remains a separate check.
4. Verify an initial delivery, dashboard and backup. Review weekly and rotate credentials before expiry.

Version 3.6.0-rc.1 adds migration 032 for the calendar-month correction queue. Back up
before upgrade and use an isolated pre-upgrade restore to roll back. Weekday grace defaults to zero.

## Agent deliveries

In 3.7.0-rc.1 each team lead grants one dedicated **Data writer** access to only the
intended datasets. Download **Writer instructions** from Integrations. The JSON file
contains the project and subject, allowed field definitions, endpoint URLs and MCP tool
names. Treat it as internal configuration. Supply the short-lived token separately.
Check the live schema at run time. Keep a run manifest with the source count and unique
batch IDs in the agent. See [REST and MCP](api.md) for wire examples.

1. Validate each batch of up to 1,000 records. A successful preview forecasts inserts
   and replacements at read time. It reserves neither an ID nor a write. Row validation
   reports the first error per bad row in `issues`. Structure and append conflicts may
   stop at the first error.
2. Submit the same content and ID. Check the receipt after a timeout. Retry the
   **identical** payload and ID for a transient failure. For different content use a
   fresh ID. A run with multiple batches can have partial success.
3. In **Datasets → Import history → Reconcile a delivery**, paste up to 50 IDs at a
   time and compare the accepted input rows to the relevant source count. Inspect the
   observation range and actor on each receipt. Confirm period and group coverage
   separately in Project health. Matching counts alone cannot prove unique coverage.
4. More than 25 existing keys in one service upsert returns `review_required`.
   The lead inspects the source and uses the manual import preview and explicit apply
   action or row corrections. Review quality again after repair. No automatic exception
   approval is issued. This guard applies per request. It does not impose a cumulative
   daily quota. Revoke a suspected misbehaving service immediately.
