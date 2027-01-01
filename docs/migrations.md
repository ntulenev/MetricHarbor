# Imports and migration

## Propose a dataset from a file

As a project administrator, open **Datasets → New dataset → Suggest fields from CSV**.
Choose the delimiter and a UTF-8 file. The browser inspects up to 100 complete
records in the first 128 KiB. It keeps leading zeroes in identifiers and asks
you to choose the observation column when several dates qualify. Use ISO dates
or timestamps with an explicit offset. Convert ambiguous dates before importing.

Select **Use suggested fields**, then review the editable fields, decimal types,
row keys and time zone. Dates start at UTC midnight. A unique sample key can
still repeat later in the file. Check the confirmation box after the last edit.
Creating the dataset opens the import workflow. Select the CSV again, verify
the column mapping and run validation on the complete file before committing it.
Only the approved schema is sent when you create the dataset.

When two dates qualify, the importer checks the headings against the approved
fields. If only one date is left over, it can suggest that column as the
observation time even after a reorder. Review the timestamp and format manually
when the headings have changed. A saved mapping takes precedence.

For optional numeric, date and Boolean fields, **Also treat blanks as missing**
lets you use both blank cells and a marker such as `NULL` in the same file.
Check the setting before validation. A blank text cell still means empty text
unless the missing value marker itself is blank. Required fields and row keys
keep their existing validation rules.

## Validate and import

Open **Imports and migration** as an editor or administrator. Use a UTF-8 CSV with a single header row.
Choose comma, tab or semicolon and explicitly map the headers, number format and null marker. The date
format is ISO. Time instants require an offset. An ISO calendar date represents midnight UTC. Convert
local wall times and units before loading. For example, a store field containing 001 stays text. To
change the key, create a separate empty dataset first and add the new key fields there.

1. Inspect the error report and insert, update and unchanged counts. Validation reads the target without
   reserving a receipt. A saved mapping applies to the signed-in user and that schema version only.
2. Select all parts together in order, with identical headers. Each part can be up to 16 MiB,
   with 96 MiB and 600,000 records across all parts. Selecting a source shows its row count before
   backup. Use explicit offsets and up to six fractional digits. Check validation progress or cancel.
   To resume, reopen the page and submit the same parts with the same mapping. After a response
   is lost, retry the same action. Cancel removes staged rows before applying.
3. Review the destination. Applying a delivery writes one receipt and commits the rows together.
   A changed destination invalidates the plan. Start again with a fresh preview.
4. For a migration, use a project administrator, a verified full recovery point and a replacement
   with no previous data, metrics or active writer grants. Freeze writer traffic at the source before
   the backup. Keep the pause in place through comparison and rollback testing.
5. Compare coverage and exact sums. Inspect the sample of up to 200 grouped counts per source.
   Check the source impact list, differences in grain, missing values and units with the data owner.
   Switching supports matching field codes and compatible types. It never converts measurement units.
   Resolve pending dashboard drafts and older pinned versions first.
6. Confirm the audience and reason. Metric versions, widget bindings and publications change in one
   transaction. Test the published pages, REST and Client MCP. Reverse the switch while both sources
   are unchanged. Reversal writes newer versions and preserves history. If writers have resumed, first
   reconcile into a fresh destination and run a new migration. Never silently discard later observations.

Copies remain separate. Applying to a replacement leaves the original source in place. Retire a source
only after reviewing retained dependencies. For another installation, follow [private recovery](backups.md).

## Cutover checks from 2.0.2

Create a fresh verified full backup after upgrading. The captured source revisions must match.
Preview returns an ordered chunk fingerprint for each request. Supply these as chunks on begin-file
and begin-migration. Stage exactly those segments. Cancel and re-preview unfinished legacy uploads.
Only lossless changes are supported. Each timestamp and original typed payload must match, including
duplicate counts, nulls and missing fields. Additional key dimensions are permitted. Unit conversion,
redistribution and changes to calendar boundaries require a separately reviewed project.
Abandon closes a stale comparison while retaining its destination for inspection. Use a new empty
dataset to start again. Keep existing writer traffic paused until rollback checks complete. Issue
new scoped grants explicitly after acceptance. Changing access ends the reversal window.


## Ownership and impact

Review the dashboard revision, page, widget and retained version in Source impact. The grant list
includes project-wide and dataset scopes. When an owner is blocked or loses the administrator role,
a current administrator can choose **Take over migration**. The audit entry identifies the new actor
and job. This keeps the original source and destination stamps and backup checks. If either side
has moved, close the review and reconcile changes in a new empty destination.

Large imports are staged in chunks. Apply and Compare are atomic operations. Allow disk space
for staged data, indexes, WAL and a verified recovery point. The row and byte ceilings are
input limits. Validate the maintenance window and client memory with representative files.
