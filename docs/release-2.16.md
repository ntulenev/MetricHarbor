# MetricHarbor 2.16.0-rc.1

## Review calendar

A project administrator can open **Project health → Report reviews** and pick a
published dashboard and [team view](live-views.md). Choose weekly or monthly.
The view supplies the page and filters. The schedule replaces its date range
with the last complete Monday-to-Monday week or calendar month in the project
reporting zone. A fixed widget retains its own dates. Review the next two
calendar boundaries before enabling the schedule.

The first run is due on the next worker pass, normally within a minute. It
creates a private [report draft](report-editions.md) and never publishes data.
Each view has one schedule. The same view, cadence and cutoff produce at most one
draft, even after a restart. Changing the frequency may prepare another draft.
If a service outage spans multiple boundaries, only the most recent complete
period is prepared. The schedule shows the number skipped.

Changed selections, source revisions, missing administrator rights or invalid
report inputs pause the schedule. Resolve the cause and use **Update and enable**.
Temporary errors retry every five minutes and pause after three attempts.
Schedules use the same widget and storage limits as manual drafts. Old or
unsupported layouts should be reviewed before scheduling.

## Approval and updates

Editors and administrators see up to 100 recent pending drafts. Coverage is
captured with the draft. Links to the quality inbox and alert center indicate
current issues anywhere on that source dashboard. Check the underlying period
and sources before approval. Incomplete readings require an explicit reason.

Members choose **Dashboards → Report updates → Subscribe to reports**.
The list includes recent approvals after opt-in while the same publication
is current. Unsubscribing removes these updates. No report contents are emailed.

## Public link inventory

Administrators can preview the dashboards to include in a future approval list
under **Project health → Report reviews → Public sharing inventory**.
Record which external consumers use the visitor URL, individual widget routes,
raw metric queries and links to other dashboards. The portal cannot identify
anonymous consumers automatically. The proposed list is local to this screen.
This preview changes no permissions or addresses.

## Upgrade and verification

Run migration 029 after 027 and 028. Give the runtime role access to the three
review tables. A restore must pause schedules and remove subscriber preferences
before reconnecting users. Rollback requires the matching pre-upgrade backup
and application. Verify newer writes and withdrawals before reopening access.
Local verification covers unit and regression integration tests. Performance,
visual acceptance, upgrade rehearsals and recovery remain open.
