# Verification log

Stage 0 covers the solution, schema runner, build contracts and cleanup. Run npm ci, dotnet restore src/MetricHarbor.slnx, dotnet build src/MetricHarbor.slnx --no-restore, dotnet test src/MetricHarbor.slnx --no-build and dotnet publish src/MetricHarbor -c Release --no-restore. Run build/Test-Clean.ps1 from PowerShell 7. Use Docker for isolated PostgreSQL tests.

Stage 1. node tests/access.mjs starts a disposable cluster and a signed local OIDC issuer. Concurrent removals returned 200 and 412 with one remaining administrator. Both CLI and Visual Studio passed the negative build controls.

Stage 2. node tests/data.mjs passed replay, rejection with row and field, append conflict, manual edit/delete and restart on PostgreSQL. The sum test continues in stage 3 with the shared query engine.
