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
