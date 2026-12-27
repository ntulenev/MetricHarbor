# Verification log

Stage 0 covers the solution, schema runner, build contracts and cleanup. Run npm ci, dotnet restore src/MetricHarbor.slnx, dotnet build src/MetricHarbor.slnx --no-restore, dotnet test src/MetricHarbor.slnx --no-build and dotnet publish src/MetricHarbor -c Release --no-restore. Run build/Test-Clean.ps1 from PowerShell 7. Use Docker for isolated PostgreSQL tests.

Stage 1. node tests/access.mjs starts a disposable cluster and a signed local OIDC issuer. Concurrent removals returned 200 and 412 with one remaining administrator. Both CLI and Visual Studio passed the negative build controls.

Stage 2. node tests/data.mjs passed replay, rejection with row and field, append conflict, manual edit/delete and restart on PostgreSQL. The sum test continues in stage 3 with the shared query engine.

Stage 3. tests/data.mjs checks leap-day grouping (20 and 5), last values (8 and 5), incompatible grain, missing data and corrected total 27. Publication is checked with the designer in stage 4.

Stage 4. tests/data.mjs passed publication, draft conflict, pinned version and widget filtering across restart. Playwright exercises the designer with separate browser sessions. The initial local sign-in dropped the issuer claim. The callback now preserves it explicitly.

Stage 5. tests/data.mjs uses the MCP client SDK for real initialize, tools/list and tools/call on separate audiences. The writer was revoked mid-session and the independent reader retained access. The published series returned 27 before correction and 25 after reverting, with 20 for north.
