# Populated predecessor rehearsal

Use this opt-in check for release qualification. The routine unit and regression
run tests the matrix and assertion helpers with synthetic responses. It never
starts a predecessor, migrates a database or performs a restore.

Run from the candidate checkout with the .NET SDK, Node, Git, tar, Docker and
the project dependencies installed. Build the candidate before starting. The
default candidate is the Debug host. To test a published host, set `HARBOR_DLL`
to its absolute DLL path. Use a disposable machine with only test configuration,
no outbound delivery destinations and the trusted local tags below.

```powershell
node tests/predecessor.mjs --matrix
node tests/predecessor.mjs v3.0.0
node tests/predecessor.mjs v3.0.1
node tests/predecessor.mjs v3.1.0-rc.1
node tests/predecessor.mjs v3.1.0
node tests/predecessor.mjs v3.2.0
node tests/predecessor.mjs v3.3.0
```

The standalone 3.x checks start on schema 030. They verify an approved v2 link,
the original report, its correction, personal and team views, a schedule and a pending
upload across migration 031. A 3.0 capture keeps its original table. The
3.1 checks compare the stored presentation of every widget before and after
the update, including the linked correction. For 3.4 qualification, use the stable
v3.3.0 tag. The upgraded reader must find both editions by their saved filter value.
A service grant must still be refused. An independent restore requires quarantine.

The matrix tests each direct transition independently. To repeat one, pass its
exact tag in place of `--matrix`. The harness resolves each tag to a commit,
publishes the matching application and seeds a temporary PostgreSQL 17 database
with the tag's own demo script. All application writes use that version's routes.

| Source | Ledger | Additional state carried forward |
| --- | --- | --- |
| v2.12.1 | 024 | Delivery, viewer grant, working anonymous link and staged file |
| v2.13.0-rc.1 and v2.13.0-rc.2 | 026 | Metric watch |
| v2.14.0-rc.1 | 027 | Reader default and shared team view |
| v2.15.0-rc.1 | 028 | Approved edition and linked correction with a filtered total of 20 |
| v2.16.0-rc.1 | 029 | Enabled review schedule and reader subscription |

Single-tag checks through 2.12.0 retain the earlier, smaller fixture. Use the
actual last deployed 2.x binary and matching installation in the separate site
rehearsal if it differs from the tagged source or includes custom settings.

## Evidence to retain

- Confirm the complete migration chain through 031, the signed-in total of 32,
  the filtered edition and saved selections where supported. Compare the published
  dashboard design and all three memberships. Verify the reader can open the
  publication but cannot list members. Confirm one viewer grant still works and
  an independently revoked grant remains unusable.
- Check retirement of public v1 links and refusal of the old address on v2.
  Preview a pinned publication, approve it at a fresh address, verify a widget
  reading, reject direct metric access and withdraw the approval.
- A file staged under the retired audience revision must fail with HTTP 412.
  Verify it has written nothing, cancel it, review and stage a replacement, then
  replay the new apply request and confirm a single inserted observation.
- Restore the original dump to a separate database after stopping the candidate.
  Quarantine it before starting the matching predecessor. Verify the old link and
  grant are unusable, the file is cancelled, the later write is absent, reports
  need approval again and review schedules and subscriptions are inactive.
- For ledger 029 the runner also restores a copy and deliberately fails the
  migration when recording 030. It checks that 029 and the original address
  remain intact, then exercises rollback and forward recovery on separate
  copies of the untouched dump. Forward recovery quarantines before migration
  and verifies reader access, drafts, cancelled files and paused schedules on 031.
- Retain the successful JSON line per source including commit, predecessor and
  candidate DLL digests, UTC start and finish, PostgreSQL image ID, migrations and
  restored schema. The rollback interval includes failure injection for 029.
  The isolated database container, dump and scratch publish
  directory are removed after the scenario. A failed assertion stops the matrix.

This check runs published application binaries with a disposable identity issuer.
Record the deployment image digest, keys and configuration inventory separately
during [site recovery](deployment.md#recovery-and-rollback). The staging and
rollback checks provide no production recovery time or capacity measurements.
