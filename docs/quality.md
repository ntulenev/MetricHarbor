# Delivery quality

An import can arrive on time and contain only last week's data. **Project health**
shows the last delivery time and reporting coverage separately. Editors and project
administrators can investigate issues. Only a project administrator can change rules
or grant a service access to the monitoring feed.

## Set a reporting rule

1. Open a project, choose **Project health**, find the dataset and expand
   **Reporting window**. Each dataset starts with the window check off.
2. Select **Daily**, **Weekly** or **Calendar month**. A week starts on Monday.
   Months begin on the first day. All boundaries follow local midnight in the
   dataset time zone, including changes to the UTC offset.
3. Choose 0–20 extra weekdays after the exclusive end of the window. Monday through
   Friday count, including holidays. Then add 0–168 elapsed grace hours. Choose a minimum of 1–1,000,000 observations. One checks for any data.
4. To check expected groups, choose a text field and enter one required value per
   line. Matching is exact and case sensitive. Commas belong to the value.
   The form trims surrounding whitespace. Use up to 100 distinct values with
   up to 160 characters each. Leave both settings empty for a count check alone.
5. Choose **Save reporting rule**. The first check covers the latest window whose
   deadline has passed. Earlier periods are outside the new rule. Changing the
   requirements retires outstanding issues for the old version. Switching off
   keeps their history.
6. To extend this rule into earlier months, choose **Check earlier periods from**
   and **Queue history check**. Use dates up to 731 days before the first monitored
   period per request. A partial period includes its full local calendar window.
   Repeating an already covered request adds no work. The queue checks up to 32
   changed periods per dataset per pass. Use **Check now** in the Quality inbox
   or let the monitor process the queue. Resolve any findings and compare again.

Project administrators can also post to
`/api/v1/projects/{projectId}/quality/rules/{dataset}/history?from=2028-01-01`
with the reviewed rule revision in `If-Match`. The response is the number of
periods added to the queue. A concurrent change to the rule returns 412.

For example, set a weekly rule in UTC with six hours of grace, a minimum of
14 observations and required services East and West. The period from Monday
2 March 2026 up to Monday 9 March is due on 9 March at 06:00 UTC. Fourteen
East observations still produce a missing West finding. The minimum applies
to the whole period and each required group needs at least one observation.

| Check result | What to investigate |
| --- | --- |
| Missing delivery | No observations in the period. Review the data source and the import receipts. |
| Only older data delivered | The period is empty and the latest accepted delivery since its start ends before it. Check source date filters. |
| Missing groups | The period has rows but lacks one or more required text values. Check the names and the group field. |
| Too few observations | All required groups exist but the row count is below the minimum. |
| Complete | The minimum and group requirements hold. An active issue for this period resolves automatically. |

## Work through an issue

Choose **Project health → Quality inbox**. Active issues show the reporting date,
deadline, missing groups, count and assignee. Use **Affected dashboards** to open
the relevant publications or drafts. **Review receipt** opens an associated batch
when available. **Review observations** opens the correction screen. Use the import
workflow to supply missing rows.

- **Acknowledge** records that an editor has seen the issue. Choose **Assign or
  add a private note** to route it to an active editor or administrator or to record
  context. **Issue history** keeps these changes across restarts.
- **Check now** evaluates the latest period, changed slices and outstanding
  deadlines. The server also checks for work on startup and once per minute.
  An idle dataset needs no dashboard visits. After a long outage, each pass catches
  up by up to 14 periods and processes up to 32 queued corrections per rule.
- The same dataset, rule version and local period share one issue. Replaying a
  delivery preserves acknowledgements. Repairing a period closes only that finding.
  Removing required data can reopen it. **History** separates resolved and retired
  findings from active work. A conflicting edit requires reloading the issue.
- Ordinary viewers and anonymous visitors keep the existing published freshness
  indicators. Rules, notes, receipts, assignees and issue history are private.

The existing **Delivery settings** interval and
[command-line check](../src/Persistence/Operations/check-deliveries.sql) remain
independent. They check time since import. The event feed covers reporting rules.

## Connect an external notifier

In **Integrations** create a separate service subject with the **Quality monitor**
profile, expiry and explicit dataset list. Obtain a bearer token for the API
resource with the matching subject and service claim as described in
[REST access](access.md#rest-and-mcp-access). Give the notifier the project ID.
Existing viewer and writer grants have no feed access. A monitor has no permission
to read observations, dashboards, issue history or notes, or to change anything.

Poll `GET /api/v1/projects/{projectId}/quality/events?cursor=0&limit=50`.
The cursor is an exclusive decimal event ID. The default limit is 50, maximum 200.
A synthetic page looks like this.

```json
{
  "events": [{
    "id": "41",
    "issue": "00000000-0000-4000-8000-000000000022",
    "dataset": "00000000-0000-4000-8000-000000000011",
    "period": "2026-03-02",
    "at": "2026-03-09T06:00:13Z",
    "kind": "opened",
    "finding": "missing_groups"
  }],
  "nextCursor": "41",
  "hasMore": false
}
```

Deduplicate by installation, project and event ID. Save `nextCursor` as a string
after processing a page successfully. Fetch the next page immediately when
`hasMore` is true. An empty page preserves the cursor. IDs can have gaps.
Keep a checkpoint per grant and restart from zero for a newly expanded scope.
A retry can repeat an event. Group notifications by `issue` and handle
`opened`, `updated`, `resolved`, `reopened` and `retired`. Acknowledgements,
assignments and comments are excluded. Grant expiry and revocation apply to the
next request. Notification delivery and credentials stay outside MetricHarbor.

## Private REST operations

Use the project prefix `/api/v1/projects/{projectId}/quality`. See the
[OpenAPI schema](openapi.json) and [integration example](../tests/quality.mjs).

| Operation | Usage |
| --- | --- |
| `GET /rules` | Read saved rules, their revisions and latest evidence. |
| `PUT /rules/{dataset}` | Administrator only. Send `If-Match: "1"` on the first save, then use the schedule revision. |
| `POST /check` | Run an editor check and return the current schedules. |
| `GET /issues?closed=false` | Use `closed=true` to see resolved and retired findings. |
| `GET /issues/{id}/history` | Read private transitions with the newest first. |
| `PUT /issues/{id}` | Send the issue revision in `If-Match`. Use `{"action":"acknowledge"}`, `{"action":"assign","assignee":null}` to clear assignment, a member ID to assign, or `{"action":"comment","comment":"Repair started"}`. |
| `GET /events` | Read notification fields as an administrator, editor or scoped monitor. |

For the issue and history lists, `cursor` is a zero-based offset and `limit`
is 1–200. For events use the returned sequence cursor. A missing write revision
returns 428 and a stale one returns 412.

## Following historical checks

In **Project health → Reporting window**, check the latest assessment, monitoring start and
pending periods separately. Queue earlier history once and use **Refresh queue** to follow it.
The worker checks up to 32 queued periods per dataset per pass. The Quality inbox also lets
a lead run a check. Zero newly queued periods means the boundary already covers that date.
Check the pending count and open issues before declaring delivery complete.

The project `GET /quality/rules` response includes `monitoredFrom` and `pendingPeriods` for
each rule. Changing the rule resets this history. A reader sees the relevant coverage state
for their dates. Pending assessments, active issues and unmonitored history each withhold a
combined reading, with different guidance for each case.
