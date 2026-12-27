# MVP verification

The prototype uses schema version 006. The release tag is the prefix v followed by the Version property in src/Directory.Build.props. CI verifies the tag on release pushes.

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
node tests/data.mjs
node tests/demo.mjs
npx playwright install chromium --only-shell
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

## Portal checks

The harbour Playwright test starts from [the SQL demo](../src/Persistence/Demo/setup.sql). It measures rendered SVG label bounds, checks that the series key stays outside the plot and checks both themes at phone, tablet and desktop widths. It also checks filter reset, tab navigation, series selection, unsaved edits and the mobile menu.

The public viewer test opens an isolated visitor session, checks dashboard filters and metric previews, and verifies that the public route rejects private projects, drafts, raw data, administration and writes. It also checks stale settings, revocation after a restart and private restoration after archiving.

After building and installing Chromium, run `node build/screenshots.mjs --inspect` to regenerate the README gallery and check widths from 360 to 1680 pixels. Additional phone and tablet captures go to `src/Host.Tests/bin/TestRuns/gallery`. The capture script uses an isolated database, a temporary local identity provider and synthetic data.

For visual review, check the following cases.

- Wide line charts place short series names at separated endpoints. When the endpoints are crowded, missing or too long, check that the key wraps above the plot. A single series needs no key. See the [ONS chart element guidance](https://service-manual.ons.gov.uk/data-visualisation/build-specifications/chart-elements).
- Check that line patterns, markers and the values table convey the data without relying on colour alone. Verify the default series against the plot background in both themes. Recheck any custom widget colours against the [W3C guidance on non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html).
- Open the metric editor, dataset history and access controls at narrow widths. Every field and action should remain reachable. Check the visitor view after restarting in demo mode.

## Evidence by stage

| Stage | Checks and observed results |
| --- | --- |
| 0 | Build, restore and release publish worked. The compiler rejected missing XML, bad XML layout, two types, nested types, invalid logger injection, raw configuration access, route dependencies and incorrect field order. An undocumented test type compiled. Both CLI and Visual Studio MSBuild ran the negative controls. |
| 1 | tests/access.mjs exercised signed identities and two database connections. Removing the sole admin returned 409. Two removals against the same revision returned 200 and 412, with one administrator remaining. Another project retained a separate viewer role. |
| 2 | tests/data.mjs created the schema, replayed an accepted batch, checked a conflicting fingerprint, a failed second row, an append collision and stale manual edits. Reloading after restart preserved the rows. |
| 3 | The reference leap day returned groups 20 and 5, last values 8 and 5, a total of 25 and a corrected total of 27. Empty days remained empty. An invalid precomputed rollup was rejected. |
| 4 | Playwright created two projects and built two tabs, a KPI and a bar chart without JSON. A reader saw only published content. A competing edit failed. Reload, restart, theme switch, keyboard focus and widths 390, 768 and 1440 were exercised. An API check revised sum to max while published widgets retained the previous calculation. |
| 5 | The SDK initialized both resources and checked the four ingestion tools and five reader tools. A client token failed on the admin resource. Reading the published series returned 27, then 25 after reverting the correction and 20 with a north filter. A revoked writer failed while an independent reader continued to work. |
| 6 | The published host served its HTML, JS, CSS and version. The demo test seeds Engineering and Online Store through REST and SQL in separate databases. It compares all 84 observations and batch fingerprints, checks that SQL refuses a populated REST workspace and repeats setup after editing a row. An Admin MCP correction changed Engineering from 14 to 20 releases while Online Store stayed at 25 orders. After restoring the row, the isolated visitor host denied raw data, drafts, writes and MCP. |

## Upgrade and access checks

A disposable PostgreSQL 17 database initialized with the five migrations and demo SQL from v0.1.1 was migrated twice with the v0.2.0 host. Both passes ended on schema 006 with two private projects, six memberships and 84 observations. Existing installations must run the host's `migrate` command before starting the updated server. The Compose migration service runs this command.

The gallery capture registers an unassigned account, grants a project role, opens a shared dashboard, disables sharing and creates separate service grants. It runs [the local access example](../examples/local-access.mjs) using the temporary issuer. Both REST and MCP returned the leap-day total of 25 and the ingestion endpoint returned the Orders schema.

## Storage checks

Three consecutive local `dotnet test src/Models.Tests --no-restore -m:1` runs each left 12,952,641 bytes and 59 directories across the direct bin and obj outputs of Models, Models.Tests and Analyzers. This measurement covers the domain build and tests only. A solution-wide dry run found 13 project directories and 26 outputs, selecting 215.87 MiB and removing nothing. The disposable checkout exercised preview, WhatIf, removal, repetition, paths outside the checkout, missing projects, nested Git, links, tracked outputs and unrelated bin directories.

## Remaining work

Stage 7 is unverified. No throughput, storage capacity, recovery time or availability claims follow from these functional checks. Measure the 3,288,000-row workload, concurrent reads during import, cold and warm p95, disk growth, backup restoration and observability before a stable release. Review deployment credentials and multi-instance ticket storage. CSV, general formulas, richer visualizations and MCP authoring are outside this prototype.

The visitor process runs with the production environment and without sign-in handlers. An early Compose check found that registering OIDC there initialized an unused development authority. The isolated demo test now uses production settings on restart and verifies /version and static assets.
