# MetricHarbor

Self-hosted project dashboards for metrics you supply. The portal never collects data from external systems.

Use Docker Compose v2 with Linux containers. Run `docker compose up --build` and open http://localhost:5080. For native development use .NET 10, Node 24, Git, Docker and PowerShell 7. Run `npm ci`, then `dotnet build src/MetricHarbor.slnx`. See [architecture](docs/architecture.md) and [checks](docs/implementation.md).

## Local disk

Run `./build/Clean.ps1` for a size preview or `./build/Clean.ps1 -Apply -WhatIf` to inspect removals. Stop builds, tests and local hosts before using `./build/Clean.ps1 -Apply`. Only direct bin and obj under solution projects are eligible. This includes local publish outputs there, so store archives elsewhere. The script refuses links, nested repositories and tracked outputs. It leaves node_modules, caches and Docker volumes alone. Run `dotnet restore src/MetricHarbor.slnx` afterwards. `./build/Test-Clean.ps1` exercises removal in a temporary Git repository.
