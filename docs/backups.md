# Project backups

The portal queues work and records audit events. A separate operator process reads PostgreSQL using libpq and writes encrypted packages to a protected mount. Store the key separately from both the database and that mount. Keep an independent installation backup including issuer configuration, deployment secrets and keys. See [installation recovery](deployment.md). Project packages are for private copies and migration.

## Check recovery coverage

Open **Backups → Recent operations**. Each full project package and configuration
copy shows its last successful verification. Expand **Coverage and exclusions**
to check the recovery point, expiry, contents and omissions before restoring.
The recovery point is the source cutoff. A newer verification time does not
include later writes.

| State | What to do |
| --- | --- |
| Verification needed | Verify the package before relying on it. |
| Verified | Check the scope and cutoff. An eligible operator can restore a private copy. |
| Verification failed | Check storage and the matching key. Reverify or choose another package. The prior success remains visible for reference. |
| Recovery window closed | Use another verified package. An expired package cannot be restored from this panel. |

Configuration copies contain definitions and published layouts. A full project
package also contains observations, import receipts and dashboard revision history.
Both omit report editions, follow-ups, schedules and active access. A full
installation backup is a separate operator responsibility. Project verification
does not validate installation keys, infrastructure or recovery of private reports.

## Private report decisions

Use the [isolated restore rehearsal](restore-rehearsal.md) to check a synthetic
copy and review the operator checklist before an installation recovery.

Project packages omit report editions and all associated decisions, assignments and
history. A full installation database backup contains the private revisions, including
those still stored for hidden editions. Apply the same retention and access controls
as for the underlying data. Database cleanup cannot remove older backup copies.

On an isolated full restore, [quarantine](deployment.md) returns published editions
to draft and retains the private rows. Check membership and assignments before
republishing. Only active project editors and administrators can reopen the queue
for an eligible published source. Expiry hides work immediately. Purging the parent
edition deletes all its decision revisions in the same transaction. The audit trail
retains the action and identifier without note text.

## Setup

1. Install Node 24 and PostgreSQL 17 client tools on a trusted worker. Use the same release checkout as the portal. Give the worker its own database role with access to the project tables, temporary tables, functions and audit insertion. Supply the connection with libpq settings such as `PGSERVICE` and a protected password file. Do not pass credentials on the command line.
2. Mount private off-volume storage. Set `HARBOR_BACKUP_DIR` to an absolute path. Supply `HARBOR_BACKUP_KEY` from your secret manager as a base64-encoded random 32-byte key. Retain the key version with the recovery instructions. The default per-package limit is 8 GiB. Set `HARBOR_BACKUP_BYTES` for a lower quota. Reserve capacity for temporary staging as well.
3. Run `node build/backup-worker.mjs` as a supervised service. For a scheduled single claim use `node build/backup-worker.mjs --once`. An idle worker checks every five seconds. A crashed worker's lease expires after ten minutes. Retry starts a fresh snapshot or isolated restore. Choose an interval of one to seven days. Schema 018 records longer legacy schedules in the audit log and shortens them to weekly with an immediate due date. A failed scheduled capture or check brings the next attempt forward to within an hour. The eligibility window is 30 days. Use the Expire action to remove a package. Configure independent storage retention for expired and abandoned objects. Preserve at least one independently verified point.
4. Sign in as a project administrator. Open **Backups**. A configuration copy restores published dashboard layouts as drafts without observation data. Full backup rights require a portal administrator to authorize a current project administrator in **Backup permissions**. The portal administrator must also belong to the project to open this panel. Revoke permissions before removing the member.
5. Choose **Verify**. The worker authenticates each frame and its order, checks the manifest, exercises ID remapping and dependency constraints, compares counts, time coverage and exact numeric sums and rolls back the trial restore. Only then can you select **Restore a copy**. Use an unused address code. The new project starts private with the requesting administrator only. Review proposed roles separately. The source remains available. No grant, identity token or reusable public address is transferred.

## Between installations

Use trusted operators on both sides. A full export is sensitive even when encrypted. On the source worker run the following command after verification. Use real IDs from your project and an absolute unused destination on a protected volume.

```sh
node build/backup-worker.mjs --download "$PACKAGE_ID" "$PROJECT_ID" "$OPERATOR_ID" "$DESTINATION"
```

Transfer the encrypted package by approved means. On the destination place the file under `HARBOR_BACKUP_DIR` with name `<package-id>.mhb`. Arrange controlled access to its original key through the destination's secret manager. Keep both workers on compatible releases. Create a private intake project with a separately authorized operator. Register the incoming file there and run Verify before restoring.

```sh
node build/backup-worker.mjs --register "$PACKAGE_ID" "$INTAKE_PROJECT_ID" "$LOCAL_OPERATOR_ID"
```

The account IDs identify the locally authorized operator. The worker runs with installation-level database privileges. Restrict its command line and environment to trusted operators. Reissue roles and credentials after reconciliation. Test that old links and service access fail. Compare the cutoff with the final accepted source write before reopening a writer.

## Format and recovery checks

Version 2 packages require ledger 014 or later, with an authenticated decimal, UTC and null policy plus per-field reconciliation for every full copy. Version 2 workers still accept format 1 through 2.x. Both formats store UTF-8 JSON records with ISO timestamps, distinct null and empty text values, and numeric field values encoded as invariant decimal strings. Each frame has a four-byte big-endian size, final marker, fresh 12-byte nonce, authentication tag and AES-256-GCM ciphertext. The encrypted final manifest contains format, package ID, source schema, release, cutoff, counts, frame count and SHA-256 over the records. The package includes source identifiers, schema versions, metric units and dashboard bindings. The original observation and batch identifiers remain provenance in the archive. Every restored project receives a new working identity and namespace. Full copies include all datasets. Configuration copies include the full catalog and published snapshots by default. Choose a single published dashboard to include its metric histories and their source schemas only. Restore rebinds the project preferences and clears the landing page for draft-only copies.

Use `node tests/workspace.mjs` on a disposable installation to exercise the worker and error handling. Production recovery time, lost writes and backup storage cost require a measured installation drill.

## Recovery controls from 2.0.1

Scheduled full backups queue verification automatically. The center reports eligible local full
copies separately from templates and imports. Alert before the last recovery window closes.
The worker checks a verified replacement from the same origin and scope before reserving removal.
A failed removal stays unavailable until retry. Retry rechecks storage and reconciles an interrupted
deletion only after prior evidence that the file existed. An initially missing file fails. Monitor both storage and verification failures. Configuration templates omit the roster.
The encrypted snapshot is first written to HARBOR_BACKUP_SPOOL (default system temporary directory).
Provide private local space for a package per active worker and monitor abandoned .part files.

A failed recheck suspends the recovery point, including its use for migration and as a replacement during expiry.
Its last successful check stays in the history. Check the original mount and key, then verify the package again.
Recent operations are paged in groups of 50. Active operations and the latest verified local full copy remain visible.
