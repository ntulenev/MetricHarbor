# MetricHarbor

A self-hosted dashboard builder for project teams. Bring calculated observations through the editor, REST or an ingestion agent. Each project defines its own schema, metrics, access and published pages. There are no external collectors. All fixtures and examples are fictional.

## Start locally

Use Docker Compose v2.24.4 or newer with Linux containers. From the repository root run

```sh
docker compose up --build -d
```

Open [the workspace](http://localhost:5080). Choose **owner** at the local sign-in page. Register the other sample accounts by signing in once per account or run `docker compose --profile sample run --rm seed` to populate both projects through REST. Refresh the page. A second seed skips existing project addresses.

| Local account | Engineering | Online Store |
| --- | --- | --- |
| owner | Portal and project administrator | Portal and project administrator |
| editor | Project administrator | Viewer |
| reader | Viewer | Viewer |
| operator | Unassigned | Unassigned |

For a separate visitor-only installation run

```sh
docker compose -f compose.yaml -f compose.demo.yaml up -d --build
```

Open [the demo](http://localhost:5081) after seeding finishes. Only published synthetic data is visible. This stack has its own project name and database volume. The demo exposes no sign-in, raw observations, authoring endpoints or MCP. Use the same Compose files and `down` to stop a stack. Only for a disposable synthetic stack, add `--volumes` to erase that stack's data and session keys.

These Compose files are loopback-only development fixtures. They use a passwordless local issuer and a private PostgreSQL network with trust authentication. Do not expose either service to a network, reuse these volumes with real data or run these fixtures as production infrastructure.

## Try it

1. Open **Online Store → Sales overview**. Set From to 2028-02-29 and Until to 2028-03-01. The orders KPI shows 25. Enter `north` for Store and apply the filters. The linked KPI shows 20 and the unlinked bar chart keeps both stores.
2. Open **Regions**. Follow the same steps in **Engineering** to see a different calculation for the same `volume` code and separate units.
3. Sign in as owner in development. Choose **Portal admin** to create a project with an existing user. In **Datasets**, use one required numeric column and a text row key. Observation time in UTC is always part of the key. Add records, then define a sum in **Metrics**.
4. Create a dashboard, add pages and sections, then add a widget. Use Data, Display and Filters to configure it. Apply changes, save the draft, preview and publish. Copy the page URL to share it with a project member. Revisions protect concurrent edits. Save a local copy before reloading a conflict.
5. For agent access see [REST and MCP](docs/api.md). See [architecture](docs/architecture.md) and [verification](docs/implementation.md) for deployment boundaries and tests.

## Local disk

Run `./build/Clean.ps1` for a size preview or `./build/Clean.ps1 -Apply -WhatIf` to inspect removals. Stop builds, tests and local hosts before using `./build/Clean.ps1 -Apply`. Only direct bin and obj under solution projects are eligible. This includes local publish outputs there, so store archives elsewhere. The script refuses links, nested repositories and tracked outputs. It leaves node_modules, caches and Docker volumes alone. Run `dotnet restore src/MetricHarbor.slnx` afterwards. `./build/Test-Clean.ps1` exercises removal in a temporary Git repository.
