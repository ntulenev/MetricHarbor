# MetricHarbor 2.13.0-rc.2

This candidate introduces daily metric monitoring. **Project health → Alert center**
is the private workspace for administrators and editors. The published dashboard
shows a smaller, read-only view for project members.

## RC.2 changes

Metric checks, delivery quality and outgoing notifications have independent timers.
An unavailable destination can no longer delay the next evaluation. A same-day
correction after manual resolution updates the evidence without reopening the incident.
The dashboard loads alerts independently from chart data. If alerts arrive after
the charts, expand **Metric alerts** and choose **Show on charts** to apply them
without losing the current filters. Active incidents show the opening day and the
last evaluated day. The summary identifies the all-group scope.

The combined startup experiment remains outside this candidate. No performance,
full browser, recovery or production delivery claim is made for this update.

## Configure a rule

1. As an administrator choose **Add rule**. Select a metric version and severity.
2. Select a condition. Above and below are strict bounds in the metric unit.
   Outside target uses the target and direction on that exact metric version.
   Missing measurement opens on an absent or null daily reading. Zero is observed.
3. For change detection enter a positive percentage. Day-over-day uses the preceding
   day. Deviation from mean uses the preceding 2–60 days, excluding the day under
   review. Both use the absolute difference divided by the absolute reference.
   A zero reference or any missing input makes the comparison unknown.
4. Choose 1–30 consecutive days to open and 1–30 to recover. Unknown days break a
   streak and cannot close an existing incident.
5. Choose **Save and check**. The rule runs on the last completed calendar day
   in the source time zone with the pinned calculation across all groups. Group
   shares require a grouping dimension and cannot be monitored this way.

There is one policy per version and up to 50 configured versions per project,
including disabled rules. Changing the policy retires any current incident.
Archived sources are disabled on the next scan. The background worker checks
due projects each minute, normally evaluating each rule every 15 minutes.
**Check now** refreshes the same window after a correction. Evaluation uses
recent data for streaks. It does not reconstruct incidents for days missed
while the service was offline. The demo host has no monitoring worker.

## Respond and review

- Editors and administrators can acknowledge, assign to an eligible responder,
  add private notes, and resolve with a reason. Resolution suppresses reopening
  for that evaluated day. A fresh qualifying day can open another incident.
- The history retains changes, actors, evidence and notes. Concurrent writes
  check the monitor revision. Reload after a conflict.
- On a published page, expand **Metric alerts** for active incidents and up to
  25 recent changes per metric version. Daily alerts cover all groups regardless
  of the current filters. Time-series charts reuse the existing event bands and
  event list. The page summary also covers KPIs, combined charts and hidden tabs.
  Reload the dashboard to retrieve the latest status.
- Reader responses contain only pinned metric identifiers, versions, dates,
  severity and transition kinds. Anonymous views and service credentials cannot
  request these markers or use private alert resources.

## Notifications

The operator defines fixed destinations. Default configuration has no destinations.
Project administrators opt in separately for each alias in **Notifications**.
All aliases should be descriptive and safe to display. Use a new alias for a new
recipient. Store addresses and secrets in the deployment secret manager.

| Setting | Meaning |
| --- | --- |
| `Notifications__Routes__0__Project` | Internal project UUID |
| `Notifications__Routes__0__Alias` | Unique project alias such as `operations` |
| `Notifications__Routes__0__Webhook` | Fixed HTTPS URL, redirects disabled |
| `Notifications__Routes__1__Project` and `Notifications__Routes__1__Alias` | Project and distinct alias for a second route |
| `Notifications__Routes__1__Email` | Single recipient, for example `team@example.invalid` |
| `Notifications__SmtpHost`, `Notifications__SmtpPort`, `Notifications__Sender` | SMTP with STARTTLS, default port 587 |
| `Notifications__Username` and `Notifications__Password` | Optional SMTP credentials supplied together |

Use exactly one email or webhook destination per route. Restrict outbound traffic
to approved receivers. No arbitrary destination can be submitted by an API caller.
Only incident transitions are sent. Notes, assignments, raw measurements and
thresholds stay in the portal.

Quiet hours use whole UTC hours, including the start and excluding the end.
Equal hours disable quiet time. A subscription starts after the latest event.
Disabling it discards pending delivery for that route. Critical-only filters by
incident severity. The worker groups up to 50 changes per route per pass, leases
them for five minutes and advances a durable cursor on success. A failure retries
after the lease. Delivery is at least once. Webhook consumers should deduplicate
by project and event ID. A request already in flight can complete after disabling.

## API

See the [OpenAPI document](openapi.json). Under `/api/v1/projects/{projectId}/alerts`
use GET for monitors, POST `/check` for evaluation and GET `/{key}/{version}/history`
for private history. PUT `/{key}/{version}/rule` or `/{key}/{version}/action` with
`If-Match`. Start with revision 1 for a new rule or subscription. Use the current
returned revision on subsequent edits. Route preferences are under `/subscriptions`.
GET `/markers/{board}` provides the published projection.

## Upgrade and rollback

Stop writers and take a verified PostgreSQL backup plus the matching keys and
deployment settings. Run the normal migration command before bringing up the new
image. Ledger 025 adds watches and history. Ledger 026 adds subscription cursors.
Grant the runtime role access to the new tables and event sequence. Review
notification routes before enabling any subscriptions. The [demo script](../src/Persistence/Demo/setup.sql)
expects ledger 026.

For rollback restore the pre-upgrade backup and matching image in isolation.
The [quarantine script](../src/Persistence/Recovery/quarantine.sql) clears restored
subscriptions on ledger 026. Keep outbound delivery disabled during recovery and
reconcile subsequent writes before reopening. Project data packages should not
be used to transfer notification credentials or operational history.

## Verification scope

Run `npm run typecheck` and `npm test` with synthetic fixtures and disposable
PostgreSQL databases. The notification unit tests use an in-memory HTTP receiver.
Live SMTP and webhook delivery, full recovery, browser acceptance and load
measurements remain separate checks.
