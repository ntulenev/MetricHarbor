# Release verification

## Current default

Run `npm test` once for a routine build. Use the working tree with the .NET 10 SDK,
Node 24 and Docker running Linux containers. Run `npm ci` on a fresh checkout
or when the lockfile changes. The [quick runner](../build/quick.mjs) stops on
the first failing suite and runs only unit and regression integration tests.

- `dotnet test src/MetricHarbor.slnx` builds the solution with its analyzers
  and runs all .NET test projects, including disposable database tests.
- Node runs the client unit tests, including calculations with synthetic
  timing samples. These tests generate no browser load.
- The [demo integration check](../tests/demo.mjs) exercises the local Debug
  host with disposable PostgreSQL databases. It compares SQL and REST seeds,
  checks REST and MCP access, compares selected readings and contract snapshots, and
  verifies read-only restrictions. After intentional contract changes, run the demo
  regression with `UPDATE_CONTRACTS=1` once, inspect the diffs, then run normally.
- The [quality integration check](../tests/quality.mjs) covers reporting windows,
  private triage, correction isolation, restart, scoped events and revocation.
  It also checks alerts, live views, recurring review drafts and public approvals.
  The [guided setup regression](../tests/guided-setup.mjs) follows a CSV handoff
  from an administrator to an editor through publication and a reader drill-down.
- The [report integration check](../tests/reports.mjs) verifies exact captured
  values, stale publications, access, draft approval, linked corrections,
  withdrawal and expiry against a disposable database. It also exercises private decision revisions, assignment races, issue links and project isolation.
- The [proposal integration check](../tests/proposals.mjs) covers MCP scope,
  layout validation, replay, review, changed sources, audience changes,
  adoption, publication attribution, revocation and restart. It also checks
  chart annotations, formatted content, unsafe links, audience filtering and
  published context through REST and MCP. The same check publishes
  stacked bars, heatmaps and a dual-axis chart, reads a secondary axis by
  offset and verifies the public series response. The [chart unit tests](../tests/client/advanced-series.test.js)
  exercise signed data, sparse calendars, scale alignment and selection.

Keep this default until full verification is requested again. The sections
below describe optional checks. Skip repeated builds, browser suites, upgrade
and recovery rehearsals, deployment tests and separate analyzer controls in
routine builds. Run performance tests **only on explicit request**, including
the usage matrix, grouped charts, query timings and capacity diagnostics.
Restoring full functional coverage does not automatically request load tests.

Stop builds and test runners before merging. The quick suite, isolated fixtures and
populated upgrade checks register their process under `bin/TestRuns`. Cleanup refuses
to start while a registered process is active. Once the process exits, retry
`./build/Clean.ps1 -Apply`. Stale markers from a stopped process are ordinary output.

## Full release verification

Versions 3.4 and 3.5 use schema version 031. Versions 3.6 through 4.0.0-rc.2 use schema 032. Versions 4.0.0-rc.3 through 4.0.0-rc.6 use schema 033. Versions 4.0.0-rc.7 through 4.0.0-rc.9 use schema 034 for independent ownership and delivery timers. Full candidate verification runs three clean-checkout cycles. Each cycle starts a separately copied publish directory with its own working directory, tests both renderers and records the relative paths, sizes and SHA-256 digests of all published files. Keep the raw manifest with the commit and runtime versions to identify the exact distribution.

The comparison digest must agree across the three builds in the same checkout. It normalizes the generated Last-Modified header values in MetricHarbor.staticwebassets.endpoints.json. The raw identity includes these timestamps. A different checkout path can also change assemblies and debugging symbols.

The release tag is the prefix v followed by the Version property in src/Directory.Build.props. Hosted workflows are disabled while the repository is private. Verify releases locally.

## Repeat from a checkout

Install Git, Docker with Linux containers, the .NET 10 SDK, Node 24 and PowerShell 7. These tests use disposable PostgreSQL instances. No external accounts or connection settings are needed.

```powershell
npm ci
dotnet restore src/MetricHarbor.slnx
dotnet build src/MetricHarbor.slnx --no-restore
dotnet format src/MetricHarbor.slnx --verify-no-changes --no-restore
dotnet test src/MetricHarbor.slnx --no-build
npm run typecheck
npm run test:client
node tests/access.mjs
node tests/workspace.mjs
node tests/data.mjs
node tests/demo.mjs
node tests/quality.mjs
node tests/reports.mjs
node tests/proposals.mjs
node tests/upgrade.mjs
npx playwright install chromium --only-shell
node tests/recovery.mjs
node tests/decision-restore.mjs
node tests/portfolio-restore.mjs
npx playwright test tests/e2e/report-library.spec.js
# Requires local tags v1.3.0, v2.0.0, v2.1.0, v2.2.0, v2.3.0-rc.6, v2.4.0-rc.1, v2.5.0-rc.1, v2.6.0-rc.1, v2.7.0-rc.1, v2.8.0-rc.1, v2.9.0-rc.1 and v2.10.0-rc.1
node tests/legacy.mjs
node tests/predecessor.mjs v2.0.0
node tests/predecessor.mjs v2.1.0
node tests/predecessor.mjs v2.2.0
node tests/predecessor.mjs v2.3.0-rc.6
node tests/predecessor.mjs v2.4.0-rc.1
node tests/predecessor.mjs v2.5.0-rc.1
node tests/predecessor.mjs v2.6.0-rc.1
node tests/predecessor.mjs v2.7.0-rc.1
node tests/predecessor.mjs v2.8.0-rc.1
node tests/predecessor.mjs v2.9.0-rc.1
node tests/predecessor.mjs v2.10.0-rc.1
# Six populated 3.0 upgrade scenarios. Requires the tags listed in docs/predecessor.md.
node tests/predecessor.mjs --matrix
# Populated upgrade from the previous stable release and independent rollback.
node tests/predecessor.mjs v3.1.0
node tests/predecessor.mjs v3.4.0
node tests/predecessor.mjs v4.0.0-rc.8
npm run test:e2e
dotnet publish src/MetricHarbor/MetricHarbor.csproj -c Release --no-restore
$env:HARBOR_DLL = 'src/MetricHarbor/bin/Release/net10.0/publish/MetricHarbor.dll'
node tests/demo.mjs
Remove-Item Env:HARBOR_DLL
./build/Test-Clean.ps1
./build/Clean.ps1
./build/Test-Standards.ps1
```

Test-Standards clones the committed HEAD, checks clean CLI and available Visual Studio builds and injects temporary violations there. Test-Clean creates a disposable repository. Browser traces and screenshots are retained only on failure in src/Host.Tests/bin/TestRuns/e2e. The release configuration also supports dotnet test with -c Release.

## Release evidence

See the [3.0 verification record](acceptance-3.0.md) for the local results and remaining installation checks.
The default suite checks the upgrade helper logic with synthetic inputs. Starting
a previous binary, migrating and restoring an installation are separate rehearsals.

## Portal checks

For an explicitly requested performance run, use the [local usage matrix](capacity-diagnostics.md#local-usage-matrix) to assess the
25-viewer maximum, typical three-month dashboard and occasional two-year read.
Keep the older grouped and reference profiles separate for regression comparisons.

Run `node tests/grouped.mjs` separately on an idle host after building the portal and installing Chromium.
It uses a disposable database with three years of observations and ten independent browser contexts
on the same published dashboard. It verifies all 1,800 site and date combinations for orders and sales,
warms up once and measures six rounds. Both data arrival and visible plots must reach p95 within
two seconds for 90 days. Raw samples are under `src/Host.Tests/bin/TestRuns/grouped`.
Set HARBOR_GROUP_READERS to 25 for grouped stress tests. The older 50-reader option
exceeds the intended usage. Only the ten-reader
profile enforces the two-second objective. Add `--profile-reads` for one warm-up and
the same number of measured waves fetching and decoding the page's series again.
The read timings exclude navigation and rendering. With this flag, the single-reader
recovery reload follows the read waves. For a separate load generator, set
HARBOR_BROWSER_ENDPOINT to a Playwright Chromium server and provide both forwarded
loopback origins as described in the [capacity protocol](operations.md#measuring-published-pages).
Keep the fixture isolated. [Diagnostic comparisons](capacity-diagnostics.md) have a separate
summary format and cannot qualify a release.
The three-year daily selection also checks that the original oversized read is followed by two
four-widget requests. This diagnostic is separate from the monthly three-year capacity profile.

Published page reads support `start` and `count` (1–16). Editors can POST the draft design to
`/api/v1/projects/{projectId}/dashboards/{id}/pages/{page}/preview` with the draft revision in
`If-Match` and the same date and filter parameters. This evaluates the selected page without
publishing or storing the draft. Anonymous visitors have no draft endpoint.

The timeline test checks the first and last readings, label bounds, request count and deferred chart engine. The harbour Playwright test starts from [the SQL demo](../src/Persistence/Demo/setup.sql). It measures rendered SVG label bounds, checks that the series key stays outside the plot and checks both themes at phone, tablet and desktop widths. It also checks filter reset, tab navigation, series selection, unsaved edits and the mobile menu.

The upgrade test pauses an isolated schema 020 transaction after its backfill, cancels
it before commit and checks that schema 019 and its original inventory remain intact.
It then retries with two migrators. For the interrupted 030 cutover, run the
[populated predecessor rehearsal](predecessor.md) from v2.16.0-rc.1.

The installation recovery test requires Playwright Chromium. It stops the host,
makes the original database unavailable and provisions a separate PostgreSQL
container. It compares all tables and sequences before quarantine. It recovers a
synthetic key ring and issuer settings, starts with the restricted runtime role,
reconciles post-backup changes and verifies reader sign-in in Chromium. A local
listener counts attempted deliveries. The final JSON records the cutoff, last
recoverable audit entry, outage, reader-ready time and database size. These
measurements cover a small synthetic installation. Verify the deployed image,
identity provider, backup retention and recovery objectives separately.

The public viewer test opens an isolated visitor session, checks dashboard filters and metric previews, and verifies that the public route rejects private projects, drafts, raw data, administration and writes. It also checks stale settings, revocation after a restart and private restoration after archiving.

After building and installing Chromium, run `node build/screenshots.mjs --inspect` to regenerate the README gallery and check widths from 360 to 1680 pixels. Additional phone and tablet captures go to `src/Host.Tests/bin/TestRuns/gallery`. The capture script uses an isolated database, a temporary local identity provider and synthetic data.

For visual review, check the following cases.

- Wide line charts place short series names at separated endpoints. When the endpoints are crowded, missing or too long, check that the key wraps above the plot. An ungrouped measure uses its unit. Filtering down to one named series should retain that name and the matching line or bar symbol. See the [ONS chart element guidance](https://service-manual.ons.gov.uk/data-visualisation/build-specifications/chart-elements).
- Check that line patterns, markers and the values table convey the data without relying on colour alone. Verify the default series against the plot background in both themes. Recheck any custom widget colours against the [W3C guidance on non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html).
- Open the metric editor, dataset history and access controls at narrow widths. Every field and action should remain reachable. Check the visitor view after restarting in demo mode.

The [keyboard scenario](../tests/e2e/keyboard.spec.js) uses the browser's real Tab order through project navigation, schema creation, receipt lookup and widget dependencies. It publishes the synthetic board, filters it while using public navigation, retires the link and checks the refusal.

## Acceptance coverage

The [exploration fixture](../build/explore-demo.mjs) publishes two synthetic dashboards.
The [detail test](../tests/e2e/details.spec.js) checks a partial week, keyboard and touch,
anonymous access, a retired page, Back and revocation. The
[filter test](../tests/e2e/filters.spec.js) delays a read while the user changes a selection.
The [ranked table test](../tests/e2e/ranking.spec.js) compares the limited table with the
complete CSV and checks the prior reading and alternate sort. Run all three with
`npx playwright test details.spec.js filters.spec.js ranking.spec.js`.

The [target dashboard fixture](../build/goals-demo.mjs) creates a separate project in
the disposable installation. The gallery and workspace recovery test use it to
compare the original publication with restored KPIs, target lines and paired totals.
The [rate test](../tests/rates.mjs) covers a clock change, mixed aggregations and
correction of both periods. The [goal chart test](../tests/e2e/goal-charts.spec.js)
checks published values, anonymous scope, legends, keyboard, mouse and forced colors.

| Scenario | Automated evidence |
| --- | --- |
| Independent teams | [Portal test](../tests/e2e/portal.spec.js) creates two teams with different administrators in the UI, builds datasets and two metrics per team, submits rows manually and through Admin MCP, publishes and checks Client MCP and browser values after a restart. The fixed gallery fixture uses more dimensions to illustrate filtering. |
| Access and revocation | [Directory](../tests/access.mjs), [tool contracts](../tests/tools.mjs) and [public lifecycle](../tests/e2e/public-viewer.spec.js) check membership races, handover, visibility, audience revision, link rotation and mixed dataset grants. |
| Atomic ingestion | [Data](../tests/data.mjs) and [storage failure](../tests/ingestion.mjs) cover replays, conflicts, rollback, cancellation, limits, optional fields and reporting days. A deliberate trigger failure logs a PostgresException. The test verifies a 500 with no partial observations or false receipt. |
| Numerical reference | [Data](../tests/data.mjs), [demo](../tests/demo.mjs) and the two-team browser scenario compare 25 → 27 → 25, north 20 → 22 → 20 and the original published definition against a newer draft. |
| API and MCP | [Schema snapshots](../tests/contracts.mjs) are checked against live discovery without transient server URLs. The SDK calls all nine tools. Both the SQL and REST seeds run the illustrated access example. |
| Designer and charts | [Portal](../tests/e2e/portal.spec.js), [harbour](../tests/e2e/harbour.spec.js), browser gallery and [client tests](../tests/client/) cover pinned previews, conflicts, keyboard actions, layout, group identity, legend and gap behavior. |
| Complex charts | [Touch](../tests/e2e/touch.spec.js) checks long category labels, signed readings, pinning and the complete table. [Group browsing](../tests/e2e/corrections.spec.js) checks over four series and zoom and verifies recovery after a publication changes. |
| Workspace | [Browser workflows](../tests/e2e/workspace.spec.js) exercise settings conflicts, delivery review, health and draft restoration. [Workspace tests](../tests/workspace.mjs) cover backup policy, interrupted operations and [source reconciliation](../tests/migrate-source.mjs). |
| Discovery | [Search and impact](../tests/e2e/discovery.spec.js) covers visible versions, owner privacy, publication links, paging and narrow layouts. |
| Dashboard reuse | [Domain rules](../src/Models.Tests/TemplateTests.cs), [client validation](../tests/client/template-map.test.js) and [browser and REST checks](../tests/e2e/templates.spec.js) cover redaction, grant scope, mismatches, local data, publication, rollback and simultaneous retries. |
| Compatibility | [Package reader](../tests/legacy.mjs) consumes packages from v1.3.0. [Installation rehearsal](../tests/predecessor.mjs) reads the same delivery across upgrades from v2.0.0, v2.1.0, v2.2.0, v2.3.0-rc.6, v2.4.0-rc.1, v2.5.0-rc.1, v2.6.0-rc.1, v2.7.0-rc.1, v2.8.0-rc.1, v2.9.0-rc.1 and v2.10.0-rc.1 and restores the original database and executable. The [populated matrix](predecessor.md) covers 2.12.1 through 2.16.0-rc.1. |
| Operations | [Upgrade](../tests/upgrade.mjs) tests populated predecessors 005 through 033, serialization and recovery from interrupted DDL. [Restore](../tests/recovery.mjs) verifies inventory before revoking restored access. See the [capacity protocol](operations.md) and [cluster smoke](deployment.md). |

## Portfolio release regression

After the default suite, run `node tests/portfolio-restore.mjs` to exercise five
isolated leads and agents across 60 synthetic datasets. It opens Chromium for
the narrow-screen reader check. It restores a temporary PostgreSQL dump into a
second disposable container, quarantines it and rechecks the corrected portfolio,
reconciliation and writer access. The script requires the Debug build.

## After each merge

Stop running builds and tests. Preserve any required evidence before merging. Run `./build/Install-MergeCleanup.ps1` once per trusted checkout. This installs a local Git post-merge hook. It leaves existing hooks and shared hook directories untouched. The hook runs `./build/Clean.ps1 -Apply` after a successful Git merge, including a fast-forward. A hook error cannot roll back the merge.

For a manually completed conflict resolution, an existing custom hook, or an installation without the hook, run that command directly after merging. Check that `./build/Clean.ps1` reports zero outputs and that `git status --short` has no unexpected changes. The next local build needs restore. Remove only the installed MetricHarbor hook from `.git/hooks/post-merge` to opt out.

### Preview and remove local outputs

The cleanup script only handles direct `bin` and `obj` directories under solution projects.
This includes local publish outputs, generated galleries, test runs and synthetic dumps under
`bin/TestRuns`. Save any evidence or archives elsewhere first. The script refuses links,
nested repositories and tracked outputs. It leaves `node_modules`, caches and Docker volumes alone.

| Task | Command from the repository root |
| --- | --- |
| Preview the size | `./build/Clean.ps1` |
| Inspect planned removals | `./build/Clean.ps1 -Apply -WhatIf` |
| Remove outputs after stopping builds, tests and local hosts | `./build/Clean.ps1 -Apply` |
| Restore before the next build | `dotnet restore src/MetricHarbor.slnx` |
| Test cleanup in a temporary Git repository | `./build/Test-Clean.ps1` |

## Repeated verification

Run `./build/Test-Candidate.ps1` from committed source to execute three verification cycles in a new disposable clone. The script previews cleanup and removes only generated project outputs between runs in that clone. It checks for unexpected changes and reports file counts and bytes. Use `./build/Test-Standards.ps1` separately to test intentional failures on CLI and, where installed, Visual Studio MSBuild. Never point verification scripts at a production workspace.

## Scope

The supported profile uses one replica and persistent keys. Restarting requires sign-in. Use external collectors for recurring delivery. The worker handles backup schedules. Use the import wizard for CSV mapping and the designer to recover prior publications. The portal excludes arbitrary formulas, SQL dashboards and multi-replica sessions. Treat the [measured profile](release-2.2.md#capacity-and-recovery) as a reference environment and validate larger volumes independently.

## Local release checklist

Use this checklist for full verification when requested. Steps 2 and 3 include
performance measurements that require a separate explicit request.

1. Run `node build/check-release.mjs` to check the application and chart versions.
   Run the candidate cycles from committed source. Preserve raw and normalized manifests.
   The demo checks the version endpoint and the portal browser test checks the displayed tag.
   Verify the [deployment image](deployment.md#helm-deployment) with `node build/verify-image.mjs` before the disposable cluster test.
2. Run the analyzer controls and predecessor checks separately. After building, run
   `node tests/query-cost.mjs` for direct, pinned and grant-scoped reads with 121
   versions, 50 revoked grants and concurrent validation and imports. Compare multiple
   samples on equivalent equipment. These timings are diagnostic.
3. Record the grouped results, the baseline and its separate activity coverage, the
   complete installation restore, and the upgrade and rollback checks. Keep deployment
   sign-off separate from the local candidate. See [operations](operations.md).
4. After the approved merge, clean generated files, tag the exact main commit and
   run `node build/check-release.mjs --tagged`. Verify the remote branch and peeled
   tag after pushing. Do not start hosted workflows while disabled.
