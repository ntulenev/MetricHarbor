# Verification log

Stage 0 covers the solution, schema runner, build contracts and cleanup. Run npm ci, dotnet restore src/MetricHarbor.slnx, dotnet build src/MetricHarbor.slnx --no-restore, dotnet test src/MetricHarbor.slnx --no-build and dotnet publish src/MetricHarbor -c Release --no-restore. Run build/Test-Clean.ps1 from PowerShell 7. Use Docker for isolated PostgreSQL tests.
