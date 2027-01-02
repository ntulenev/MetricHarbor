# Host configuration

Before upgrading from an earlier build, run the read-only
[field label check](../src/Persistence/Operations/check-field-labels.sql) in the target schema.
For each flagged field, use the project administrator's label-field workspace command with
the reported dataset, field and current revision and a valid replacement label. Use a new
request ID for each correction. Recheck revisions after each change and verify dataset reads.

The migrator allows 600 seconds per command by default. Database__MigrationTimeoutSeconds
accepts 1 through 86400. Choose the value from a timed restore including lock waits.
Keep the PostgreSQL statement timeout and the maintenance window long enough for backfill.
Helm uses migrationTimeoutSeconds and migrationDeadlineSeconds (1500 by default).
Allow for retries and image pulls and set the Helm client timeout above the job deadline.
Stop writers first. On cancellation verify the previous ledger and retry the transaction.
The runtime command timeout stays independent.

Use the Compose stacks only for synthetic local work. For a single-replica installation use the [Helm chart](../deploy/helm/metricharbor/values.yaml) and [operating guide](operations.md).

## Company name

Set `CompanyName` in the `Branding` section of [appsettings.json](../src/MetricHarbor/appsettings.json)
and restart the portal. For a container, set `Branding__CompanyName` instead.

```json
{
  "Branding": {
    "CompanyName": "My Company"
  }
}
```

The default is empty. A missing, empty or whitespace-only name keeps the original
**MetricHarbor** logo. A configured name appears above **Metric Harbour** beside
the lighthouse on the sign-in screen and in the navigation menu. Choose a short,
single-line public name. Long names are shortened visually to fit the available
width. Hover over the name to read it in full. Both `/version` and `/api/v1/me`
return `companyName`, so use a name suitable for public display.

## Environment settings

The published application image accepts these environment settings.

| Setting | Purpose |
| --- | --- |
| Branding__CompanyName | Optional public company name for the two-line logo |
| Database__Connection | Npgsql connection for the current process |
| Identity__Issuer | Exact HTTPS issuer URL including path |
| Identity__Origin | Public HTTPS origin without trailing slash |
| Identity__ClientId | OIDC client ID, default harbor |
| Identity__Secret | Confidential client secret when required by the issuer |
| Identity__Owner | Subject for first portal administrator |
| Database__CacheSeries | Enable the bounded point cache. See [cache scope](operations.md#reproducing-the-capacity-check) |
| Identity__AllowPublicViewing | Installation-wide permission for administrators to enable sharing. The Helm chart sets this to false by default |
| Identity__Demo | Disabled by default. Only enable against a dedicated seeded synthetic database |

The application shares a pool of up to 32 PostgreSQL connections per process by default.
When all are in use, requests wait for a connection within the configured connection timeout.
Budget for other processes, backups, monitoring and reserved PostgreSQL sessions before
raising the limit. Set `Maximum Pool Size` or `MaxPoolSize` in `Database__Connection` to
choose an explicit positive limit. A higher `Minimum Pool Size` raises the default up to
the driver's maximum. Set both limits explicitly for larger pools. The maximum must cover
the minimum. Setting `Pooling=false` disables the pool and its concurrency limit.

For [assisted dashboard design](proposals.md), register the additional resource
`<origin>/mcp/author` at the issuer and permit only separately approved service
identities to request that audience. Existing integrations need no new permissions.

Configure the provider for code flow with PKCE and callback `/signin-oidc`. Keep the kind claim under issuer control and segregate user and service subjects. Supply secrets via deployment secret storage. For local provider testing signing keys are generated at startup. The local browser client is public and uses PKCE. The test issuer runs separately from the .NET host and is absent from the final image.

Run `dotnet MetricHarbor.dll migrate` as the schema owner before starting the application, using the same database name. The container command is `migrate`. Use a separate unprivileged application login. The development grants are in build/local.sql. Give application audit access only for INSERT and SELECT. Preserve data protection keys outside the writable container layer. Tickets are in-process and require sign-in again after a restart. Serve the host on HTTPS with its actual external scheme and authority.

Check /health/live for process health and /health/ready for PostgreSQL and schema compatibility. No automated retention or destructive migrations run on application startup. Keep backups off the database volume. Before a production release, test restoration with all integrations disconnected and compare roles, definition versions, published layouts and aggregate values.

## Helm deployment

1. Use a dedicated PostgreSQL 17 database and schema with encrypted transport. Give the migration login schema ownership. Create a separate unprivileged login named `portal`. As the migration owner, grant portal SELECT, INSERT, UPDATE and DELETE on future tables in this dedicated schema and USAGE and SELECT on future sequences as shown in [the grants fixture](../build/local.sql). Migration 002 narrows the audit and infrastructure permissions. Confirm portal has no schema creation, database ownership, DDL, role management or audit UPDATE, DELETE and TRUNCATE permissions. Do not give the running application the migration password.
2. Create secrets in the target namespace through the operator's secret manager. The migration secret needs `connection`. The runtime secret needs `connection`, `owner` and `clientSecret`. The TLS secret needs PEM `tls.crt` and `tls.key`. A private CA bundle can be referenced by caSecret with `ca.crt`. Maintain an encrypted key volume, independent encrypted backups of that volume and strict ACLs on the secrets. Do not pass keys via Helm values or commit credentials.
3. Build the portal image from the tagged Dockerfile. Pin image.repository and image.digest to the verified artifact in the installation values file. Set identity.origin, identity.issuer, identity.clientId, the secret references, resources, key claim and storage class. Public viewing defaults off in the chart. Set identity.allowPublicViewing only after reviewing the disclosure policy. To use ingress choose a controller capable of HTTPS to the backend and preserve Host. The portal itself serves TLS, so it does not depend on untrusted forwarded headers.
4. Render before installing. The pre-install and pre-upgrade migration Job uses different credentials from the Deployment. Its failure stops promotion. Keep the one-replica Recreate policy because tickets are in process. Readiness checks PostgreSQL and the contiguous schema ledger. Run the internal health smoke and sign in through the external origin, verify the certificate, callback, advertised resources and version before directing traffic to the new instance.

```sh
helm lint deploy/helm/metricharbor
helm template portal deploy/helm/metricharbor -f installation.yaml
helm upgrade --install portal deploy/helm/metricharbor -f installation.yaml --wait --timeout 30m
helm test portal
```

The internal smoke pod checks readiness over a cluster service name. It skips host-name validation for that internal address. Always verify public TLS separately. The key PVC is retained after uninstall. Reuse it with keys.existingClaim. Secrets, backups, PostgreSQL and issuer are supplied externally.

## Check the external route

From a trusted client with the installation's CA chain, set HARBOR_ORIGIN and HARBOR_ISSUER to the expected HTTPS URLs and run `node build/check-installation.mjs` from the exact release checkout. This read-only check verifies TLS trust, readiness, release tag, metadata for all three resources, the unauthenticated challenge, authorization redirect, PKCE and protected cookies. It does not sign in. Complete a separate interactive login and sign-out using the operator's test identity. Keep browser, backup and alert delivery evidence with the deployment record.

## Recover installation ownership

Use this offline procedure only with independent authorization and a verified backup. Stop portal traffic, verify the issuer and identity of an existing active replacement and record the operator and incident reference in the change log. With the database owner, verify both UUIDs against the users table. Run `psql -X -d restored -v current_owner=OLD_UUID -v next_owner=NEW_UUID -f src/Persistence/Recovery/transfer-owner.sql` against the intended database, substituting the verified name and IDs. The transaction verifies the outgoing owner, refuses a blocked or identical replacement and logs the outgoing and incoming IDs in installation_audit. Update Identity__Owner to the replacement subject. Restart and verify the replacement has portal access, the original identity has lost it, and project memberships are unchanged. Keep the offline operator record with the audit event.


## Recovery and rollback

The [restore rehearsal](restore-rehearsal.md) records the recovery point, checks
exact values and verifies quarantine on an independent PostgreSQL instance.

Versions 4.0.0-rc.7 through 4.0.0-rc.9 use ledger 034. Disabling a fixed delivery timer now preserves the assigned owner. Reassign any owners cleared before upgrade. Versions 4.0.0-rc.3 through 4.0.0-rc.6 require ledger 033 for file receipts and consistent change detection. RC.1 and RC.2 used 032. Version 3.6 requires ledger 032 for the monthly quality queue. Versions 3.4 and 3.5 require ledger 031. Migration 031 adds private decision history to 3.3 installations. Before upgrading from 2.x, follow the [visitor migration guide](public-sharing.md). The migration retires all existing visitor addresses. Stop writers and scheduled work, including any schema 020 daily totals backfill. Restore a matching image and database together if you roll back.

The guarded quarantine script supports ledgers 005 through 034. It checks the ledger before referencing newer tables. A 005 restoration has grants only. A 006 restoration has the sharing flag. Later ledgers have separate visitor addresses. The script also removes alert subscriptions from 026, holds published editions as drafts from 028, pauses review schedules and clears subscriptions from 029, and removes visitor approvals from 030. On 031, review [retained decisions](backups.md#private-report-decisions) before approving restored reports.

**Predecessor rollback.** Preserve an untouched copy of the pre-upgrade backup. Restore a separate copy, quarantine it and validate it with the matching earlier image. Keep the network isolated. Leave its ledger unchanged and reconcile writes after cutoff separately. The matching issuer and key versions must be available before reopening.

**Forward recovery.** Quarantine a different restored copy before running the new migrator. Verify it reaches ledger 034 with matching project and observation counts, no active sharing or grants and no automatic publication. In both paths retain the operator's authorization record and compare the audit entries for each retired grant and link.

The database operator owns encrypted daily snapshots, a separate off-volume copy, a 30-day retention window and backup-age monitoring. Planning targets are RPO 24 hours and RTO 60 minutes. Confirm stricter local needs and use continuous WAL archiving where required. Restrict backup and key recovery to the recovery team. Test quarterly and after migration changes. Back up the deployment values, issuer registrations, key volume and secret-manager versions with the same change window.

1. Drain writes and record the cutoff, image digest, schema ledger, version and latest successful batch. Take a consistent custom-format pg_dump before each upgrade. Preserve the previous release image, chart, roles and credentials. Do not issue DDL from the portal.
2. Restore with pg_restore --exit-on-error into a new isolated database. Keep ingress and integrations disconnected. Restore roles, configuration, keys and a trusted issuer separately. Check the audit sequence, users, memberships, grants, datasets, versions, dashboard pointers, observations and reference sums against the cutoff.
3. Disable public viewing at installation level. After checking the target name, run [quarantine.sql](../src/Persistence/Recovery/quarantine.sql) against the isolated restoration with `psql -d restored -v restored_database=restored -f src/Persistence/Recovery/quarantine.sql`. This retires shared URLs and all active service grants with audit entries. Review recovered users and roles as well. Never point an unreviewed restored database at a live issuer.
4. Migrate if appropriate, check readiness and the protected-resource metadata, verify old credentials and public URLs fail and compare published sums. Get operator approval before reopening access, reissuing grants or creating new links. Record elapsed time and actual lost writes. Retain the original database until reconciliation is complete.
5. Roll back configuration or a same-schema image with Helm rollback. A version expecting a predecessor ledger rejects 034. Never downgrade the ledger. For an incompatible binary return to the isolated pre-upgrade backup and matching image, or roll forward with a reviewed repair. Reconcile any writes accepted after the backup.

## Disposable checks

Run `node tests/upgrade.mjs` and `node tests/recovery.mjs` against the built host. The second test requires Playwright Chromium and compares the full synthetic inventory, including an active link and grant, before quarantine. It uses a disposable key ring and verifies recovery through reader sign-in. See the [verification instructions](implementation.md). For Kubernetes use Docker, kind, kubectl, Helm 3, OpenSSL and Playwright Chromium. Set OPENSSL to the executable if needed. Pull postgres:17-alpine, busybox:1.37.0 and kindest/node:v1.34.0 first. If kubectl is a wrapper, point KUBECTL to the actual binary so the runner can stop port forwarding before each rollout. Build both images for the checked-out version.

```sh
version=$(node --input-type=module -e 'import {versionTag} from "./tests/version.mjs"; console.log(versionTag.slice(1))')
npm ci
dotnet publish src/MetricHarbor -c Release
docker build --target identity -t "metricharbor-fixture:$version" .
docker build -t "metricharbor:$version" .
node build/verify-image.mjs
node build/cluster.mjs
```

The image check compares the published site with the filesystem of a stopped
container. It verifies the complete file list, uncompressed content and both
compressed representations after decoding. Keep the same JavaScript compiler
configuration in both builds. A change to strict mode can change bundle hashes.

For a Windows installation using the Chocolatey kubernetes-cli package, set the
forwarding process to the executable inside the package before running the script.

```powershell
$binary = Join-Path $env:ChocolateyInstall 'lib/kubernetes-cli/tools/kubernetes/client/bin/kubectl.exe'
$env:KUBECTL = (Resolve-Path -LiteralPath $binary).Path
```

The script creates a temporary kubeconfig and cluster, exercises Production mode with a disposable HTTPS issuer, checks permissions and durable keys, and performs an upgrade and same-schema rollback. The fixture identity image stays separate from the deployment. This test uses port forwarding on loopback ports 15443 and 15444. External ingress and the installation's chosen provider require separate verification.

## Restore verification at the cutoff

The local recovery rehearsal compares every public application table, including empty
tables, and sequence state on an isolated PostgreSQL installation before quarantine.
It verifies a pending delivery, schedule, template, expectation, correction and retry
receipt. Removing a schedule from the restored copy inside a rolled-back transaction
must break the comparison. The source also changes after the dump.

Quarantine retires public links and integrations, clears backup operators and schedules
and cancels unfinished jobs. Staged rows are retained for reconciliation. A cancelled
file cannot be applied. Review the source file and begin a fresh delivery after sign-off.
A replayed correction returns its prior receipt and undo restores the reference total.
Never assume writes accepted after cutoff were recovered. Reconcile them against
delivery receipts and record the actual loss window and time to reopen.
