# Operating several projects

Open **Projects → Operations** for active projects where you are an administrator or editor.
Projects are checked in sequence on demand. A failed request produces an unavailable card.
Refresh after changing membership. Administrator-only checks cover full backup verification,
service expiry and edition retention. No service credentials are required for these checks.

Open **Project health → Delivery settings** to assign an active administrator or editor.
Set **Hours between imports** to 0 for a monthly feed without a fixed hourly timer.
The owner and calendar reporting window remain active. Refresh setup after a role
change. **Reassign owner** identifies feeds whose former lead is no longer eligible.
Owners removed before schema 034 must be assigned again. A configuration copy
requires fresh assignments and credentials.

**First dashboard published** marks the end of dashboard setup. Open **Operator checklist**
for automated delivery. Its count covers active datasets with an assigned owner, an active
writer, a reporting window and a first delivery. Review manual feeds, delivery quality and
backup readiness separately. When adopting a project standard, compare the local and source
versions. A matching definition with a different version stays separate in Portfolio.
Keep real version history and review the published pins before combining projects.

**Local backup coverage** uses the latest verified, unexpired full package created here.
Operations, Project setup and Backups share this rule. Imported packages remain available
for recovery even when the original project ID matches this installation. Create and
verify a local full backup for each new project. A configuration copy only protects layout
and definition data.

**Operator inbox** shows current work and a rolling 24-hour or seven-day summary of failures.
Project cards show how many reporting periods are waiting for evaluation. Follow a pending dataset to review its reporting window. Refresh queue updates both the latest result and the remaining work while preserving edits to the rule.
If another operator saves or disables the rule while you edit it, compare their settings
with your draft. **Use saved settings** discards your edits. **Keep my draft** restores
the form for review. Save again to apply the draft to the current revision.
Open a pending count in **Operations** to review that dataset's reporting window and queue.
Administrators can change the rule or queue earlier periods. Editors can refresh the progress.
Each notice links to a project action. Failed imports use the recent issues returned by Project
health. The summary includes the first 21 unresolved quality issues and most recent 21 proposals,
plus recent backup jobs. The summary checks the latest ten failures per dataset.
Use **All rejected imports** to page through older refusals. An unavailable
project makes the summary incomplete. Refresh to retry. This is an in-app
view. Use the existing [monitor feed](quality.md) for off-site notifications.

## Bring a team online

Only project administrators can change delivery settings. Editors can use the
operator inbox to identify who to contact. If another session changes the owner
or timer, **Use saved settings** discards your edits. **Review my changes**
keeps your changed fields and loads the other saved values. Confirm the owner
before selecting **Save delivery settings**. Setting hours to zero disables the
timer and keeps the selected owner.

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
4. Under **Operator checklist**, enter an accepted batch ID for each automated dataset and select **Verify writer receipt**. Confirm the expected subject, time and channel. Repeat after grant rotation. If the receipt uses an older or unknown schema, validate a new batch with the current schema. A configured dataset can include a manual seed. **Writer receipts verified this visit** counts each connected dataset once after a successful check. Editing the batch ID clears that check. Refreshing or leaving the page clears all checks. Keep your evidence in the rollout record. A receipt proves a past delivery, so check the reporting window and alert channel separately.
5. Verify the dashboard and local backup. Review weekly and rotate credentials before expiry.

Version 3.6.0-rc.1 adds migration 032 for the calendar-month correction queue. Back up
before upgrade and use an isolated pre-upgrade restore to roll back. Weekday grace defaults to zero.

## Commission five projects

Repeat the following for **each** project before allowing unattended deliveries. Keep the results
in the team's private operating record. A successful test on one project covers only that project.

| Check | Evidence to keep |
| --- | --- |
| Identity and ownership | Unique project slug, assigned lead, dedicated writer subject, permitted dataset keys and expiry. Check a neighbouring project refuses access. |
| Feed contract | Dataset key, current schema, key fields, time zone, required groups, cadence, minimum rows, grace period and lead responsible for exceptions. Check every feed. |
| Delivery | Validate with the live schema. Record the run ID, batch IDs, accepted and changed counts, receipt and reconciliation result. Repeat the same request after a simulated timeout. |
| Failure notice | Have the agent send a synthetic refusal through the agreed channel. Confirm the right lead received one redacted notice and can open the pinned fallback. |
| Recovery | Verify a local full backup and recovery keys, restore to an isolated database and compare counts and a known reading. Verify old grants are inactive. |

Choose the rule that matches the delivery promise. If both teams must send data **every day**,
require both groups on a daily rule. A monthly rule can pass when one team skips a day because
the team appeared elsewhere in the month. Set the rule, extend monitoring to the start of the
comparison and let the queue finish. Test one missing day and its repair before trusting a total.
Use monthly rules for monthly obligations. A partial numeric field and an absent row are different
problems. The sum warning detects missing inputs on existing rows. The reporting rule detects an
absent group within its window.

## Agent deliveries

Each team lead grants one dedicated **Data writer** access to only the
intended datasets. Download **Writer instructions** from Integrations. The JSON file
contains the project, grant ID and subject, allowed field definitions, endpoint URLs and MCP tool
names. Treat it as internal configuration. Supply the short-lived token separately.
Check the live schema at run time. Keep the run ID, source row count, distinct source key count
and batch IDs in the agent. See [REST and MCP](api.md) for wire examples.

### Check a writer decision

The [offline agent example](../examples/writer-decision.mjs) accepts a fresh writer export,
a batch plan and a decoded response. It makes no requests. Download a new export after rotating
a grant or changing a schema. Use the same project and dataset endpoint for every step.
Prepare the plan from the source before validating. Keep the payload and ID together.

```js
const plan = {
  projectId, datasetId, batchId, schemaVersion,
  sourceRows: 30, distinctKeys: 30, inserts: 2, updates: 25,
  transport: "mcp", mode: "upsert"
};
const decision = reviewValidation(kit, plan, validation);
```

Use the REST body or MCP `structuredContent`. The counters in this example leave three
unchanged rows. The agent must establish the expected counts independently. If it cannot,
stop and request review. Keep `mode` in the plan for MCP and omit it from the tool arguments.

| Decision | Agent action |
| --- | --- |
| `submit` | Send the exact validated payload and ID. Check the returned receipt with `reviewReceipt`. |
| `check_status` | Read the recorded receipt by ID. Pass it to `reviewReceipt` before proceeding. |
| `counts_match` | Reconcile source keys, group coverage and time range. Check the live schema before the next batch. |
| `review` | Pause and contact the lead. Check an uncertain submission by ID before any retry. |

A successful validation reserves no data. Another writer can change the stored rows
between preview and submission. A previous receipt can match the original counts after
a schema change. It confirms the earlier delivery only.

### Delivery and recovery

1. Validate each batch of up to 1,000 records. Only a `validationBasis` of `forecast`
   predicts inserts and changes at read time. Check `currentSchemaVersion` against
   `schemaVersion`. A `receipt` result repeats historical counts, even after a schema
   change. Check status and reconcile the earlier run before proceeding. Never change
   a batch ID to retry an uncertain submission. Unchanged rows count as accepted inputs. It reserves neither an ID nor a write. Row validation
   reports the first error per bad row in `issues`. Structure and append conflicts may
   stop at the first error. Validation alone produces no failure receipt. Configure
   the agent to notify the lead separately on a failed run, including project,
   dataset, schema version, run ID, batch ID, counts and a safe error code.
   Use [the failure notice example](../examples/validation-notice.mjs) to prepare
   a notice from the downloaded contract. The external agent must deliver it
   through the team's existing channel and deduplicate by project, dataset and
   run ID. The `manualReview` URL opens the import wizard for the specified dataset only. Use **Start a separate import or
   migration** to choose another target. Selecting another target clears the chosen file. Check
   the current schema and destination. A preview refusal has no receipt. Do not
   submit a rejected payload just to create one. Omit row values and credentials.
2. Upsert replaces the full row. An omitted or null optional field clears the stored value.
   Include every value you intend to retain. Stop if the agent has only a partial update.
   Submit the same content and ID. Check the receipt after a timeout. Retry the
   **identical** payload and ID for a transient failure. For different content use a
   fresh ID. A run with multiple batches can have partial success. Resolve uncertain
   batches before planned rotation. After emergency revocation, ask the lead to check
   older receipts. Replacement grants cannot read the previous grant's receipts.
3. In **Datasets → Import history → Reconcile a delivery**, paste up to 50 IDs at a
   time and enter source rows and distinct keys. Check repeated rows across batches.
   Older and manual receipts can lack key evidence. Inspect the
   observation range and actor on each receipt. Confirm period and group coverage
   separately in Project health. Matching counts alone cannot prove unique coverage.
4. Changing more than 25 stored rows in one service upsert returns `review_required`.
   Keep the batch intact. The lead reviews the source and opens **Review manual import
   options** on the failed receipt. Confirm the dataset and batch at preview and apply.
   The repair checkpoint links back to the refusal. If the schema changed or
   the original version is unknown, review the new mapping before staging.
   An unchanged file counts toward accepted inputs and preserves the freshness
   timestamp. A partially repaired refusal stays in history. Project administrators and editors
   can apply the file. Lead review is an operating procedure. Check quality after repair. No automatic exception
   approval is issued. This guard applies per request. It does not impose a cumulative
   daily quota. Revoke a suspected misbehaving service immediately.
