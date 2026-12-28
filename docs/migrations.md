# Imports and migration

Open **Imports and migration** as an editor or administrator. Use a UTF-8 CSV with a single header row.
Choose comma, tab or semicolon and explicitly map the headers, number format and null marker. The date
format is ISO. Time instants require an offset. An ISO calendar date represents midnight UTC. Convert
local wall times and units before loading. For example, a store field containing 001 stays text. To
change the key, create a separate empty dataset first and add the new key fields there.

1. Inspect the error report and insert, update and unchanged counts. Validation reads the target without
   reserving a receipt. A saved mapping applies to the signed-in user and that schema version only.
2. Stage up to 100,000 rows and 16 MiB per file. Pause between chunks or reopen the page and submit
   the same file with the same mapping to resume. Cancel to remove staged rows before applying.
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
