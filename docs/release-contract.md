# Stable release contract

One ASP.NET Core replica with durable key storage, a production OIDC issuer and PostgreSQL 17 is the supported profile. A restart requires sign-in. Separate migration and runtime roles. External collection and scheduling remain the team's responsibility. All demonstrations use synthetic data.

## Access

| Action | Portal only | Project admin | Editor | Viewer | Writer service | Public |
|---|---|---|---|---|---|---|
| Create, archive, restore, hand over administration | Yes | No | No | No | No | No |
| Assign ordinary roles, grants, audit, enable public viewing | No | Yes | No | No | No | No |
| Emergency disable sharing | Yes | Yes | No | No | No | No |
| Schema changes | No | Yes | No | No | No | No |
| Read and edit raw rows, publish dashboards | No | Yes | Yes | No | No | No |
| Import and validate | No | Yes | Yes | No | Scoped | No |
| Edit project settings, request a rename, review or revoke multiple grants | No | Yes | No | No | No | No |
| Health, correction batches, history and staged CSV delivery | No | Yes | Yes | No | No | No |
| Switch or reverse a published source after comparison | No | Yes | No | No | No | No |
| Copy configuration to private drafts | No | Yes | No | No | No | No |
| Full project backup, schedule or private data recovery | No | Separate permission | No | No | No | No |
| Download displayed widget values | No | Yes | Yes | Yes | No | Shared only |
| Published values | No | Yes | Yes | Yes | No | Shared only |

A portal administrator assigns backup permission to an active project administrator. The Backup center requires a project role. Installation-wide restore and archive transfer are operator procedures. Exports in the chart details include only the data returned for that widget. A service identity cannot use the browser workspace routes.

A portal administrator may designate an active replacement other than themselves. Routine changes require local authority. Project creation explicitly assigns its first admin. Blocking keeps at least one active administrator even in archives. Dual roles keep their local rights. Service viewers see only entire dashboards covered by their grants. Writers read their own batch receipts only. Revocation takes effect on the next request.

A project administrator approves specific current dashboard revisions. Publishing a replacement pauses visitor access to that dashboard until it is approved again. Restrict reads, choices, links and exports to the approved layout. Exclude record tables and general metric queries. Retire legacy addresses during upgrade. A shared project still requires the current audience revision to publish. Confirm the audience again after a conflict. A snapshot pins definitions and layout while observations remain live.

## Measurements and clients

UTC instants use up to six fractional digits. Local reporting dates use half-open ranges. Repeated local hours are combined as a civil hour. Missing observations stay missing. Keep exact decimal arithmetic in storage. Reject precision loss on input. Present the declared precision consistently. Check 2028-02-29 with north 12 and 8, south 5, total 25, then change 8 to 10 for 27 and restore. Test zero, empty and null independently.

Preserve v0.2.0 REST paths, scalar UUIDs, quoted ETags and camelCase bodies. Client MCP retains five read tools. Admin MCP retains four ingestion tools. Incompatible changes require migration notes and consumer checks. Check synthetic users through sign-in, REST and real MCP sessions.

## Release evidence

Use one independently configured pair of projects, race administrator changes, test mixed grants, rollback and import replay, compare all read surfaces, publish from two sessions and check narrow and wide layouts. Run three clean verification cycles. Exercise 3,288,000 observations, ten concurrent readers, eight widgets each, with and without imports. Target p95 of two seconds for 90 days and five seconds for three years by month. Keep data and recovery drills separate from the ordinary build.

The three-year read above is the historical reference. From 2.3.0-rc.6, use the [local usage matrix](capacity-diagnostics.md#local-usage-matrix) for the agreed operating profile. Keep the three-year dataset, test three calendar months at ten readers and a peak of 25, and reserve two years of history for one reader, alone or with 24 quarter readers. The respective p95 budgets are two and five seconds for both data and visible plots. Report grouped charts and installation acceptance separately. For 3.0, use the [accepted RC.4 reference](capacity-diagnostics.md#accepted-local-baseline) to evaluate future local regressions. Independent human sign-off is waived for this release.

Planning objectives for the single-instance profile are a daily off-volume backup, at most 24 hours of data loss and a 60-minute recovery budget. Rehearse recovery with external access isolated. Operators must set their own backup schedule and confirm these objectives for their installation.
