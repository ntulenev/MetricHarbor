# Accounts, sharing and integrations

[Users and roles](#users-and-roles) · [Visitor links](#anonymous-viewing) · [REST and MCP access](#rest-and-mcp-access) · [Review and revoke access](#review-and-revoke-access)

The examples use the [local demo](getting-started.md#load-the-demo-with-sql).

## Users and roles

### Register a user and manage accounts

1. Have the person sign in once through the configured identity provider. Their account appears in **Portal admin → Accounts**. In the local demo sign in as **operator**, sign out, then sign back in as **owner**.
2. As the portal administrator, open **Portal admin**. To create a project, enter a name and a unique address such as `weekly-orders`, choose an active **First administrator** and select **Create project**. You can also archive or restore projects here.
3. Use **Block** to suspend an account across the workspace. **Unblock** restores sign-in access. Blocking removes project administrator assignments, so reassign them explicitly if needed. Assign a second administrator before blocking, removing or demoting the last one.

The first portal administrator is identified by the configured `Identity__Issuer` and `Identity__Owner` (the provider's stable user subject). The portal administrator manages accounts, project lifecycle and administrator handover. In Members, use **Transfer administration** to replace an administrator with another active user. Portal operators can disable public access in an emergency. Reading project data, managing integrations and reviewing the audit log require the corresponding project role.

![Portal admin with project creation, archive controls and the list of registered accounts](screenshots/portal-admin.png)

### Assign a project role

For a new member, ask them to sign in and open **Projects → My account ID**. A project administrator enters that UUID under **Members → Account ID**, chooses a role and verifies the returned name and ID before confirming. The project list shows only members. Only the portal administrator has the global directory. Audit dates use UTC and an exclusive end date.

For the demo, open **Online Store → Members** as **owner**. Select **operator** under **Account**, choose **editor** under **Role** and select **Assign role**. Verify the new row. Repeat with another role to replace it, or use **Remove** to end membership in this project. The same account can have different roles in different projects.

| Project role | What the person can do |
| --- | --- |
| Viewer | Explore published dashboards, apply filters and calculate published metrics. |
| Editor | Everything a viewer can do, plus read and edit observations, import data, review imports, revise metrics and design and publish dashboards. |
| Admin | Everything an editor can do, plus manage datasets, schemas, membership, anonymous viewing, integration grants and the project audit log. |

![Members page ready to assign the operator account the editor role in Online Store](screenshots/members.png)

## Anonymous viewing

Every project starts private. In a regular installation that permits public viewing, a project administrator can share selected dashboard revisions with anyone who has the link.

1. Open **Members → Anonymous viewing**. Select the published dashboards you want visitors to see and choose **Review visitor access**.
2. Check each page, chart, filter, annotation, link and downloadable result. Use **Preview filter choices** to inspect observed labels for a date range. Visitors can change dates and linked filters. The data updates as observations change. Record tables, private context, drafts and links to unapproved dashboards stay private.
3. Choose **Approve visitor access**, then **Open viewer** to check the visitor experience before using **Copy link**. Review replaces the entire approved list. Publishing a new revision pauses visitor access to that dashboard until it is approved again.
4. To change the address, select **Replace the current link** before approval. **Disable anonymous viewing** immediately stops subsequent public reads. Archiving also switches access off. A restored project starts private. Already downloaded data cannot be recalled.

**Upgrading from 2.x** retires all previous addresses. Follow the [public sharing upgrade guide](public-sharing.md) to review scope and move consumers to the [public v2 API](api.md#public-links).

<details>
<summary>See the approval controls and the visitor’s dashboard</summary>

![Members shows Sales overview as the approved revision and offers to replace or disable the visitor link](screenshots/sharing.png)

![A visitor reading the approved Sales overview without private project navigation](screenshots/public-viewer.png)

</details>

The [visitor-only demo](getting-started.md#visitor-only-demo) is a separate installation. Use the regular workspace to configure individual public projects. A link to localhost only works on that machine.

## REST and MCP access

### Grant access to a service

Sign in as a **project administrator** and open **Online Store → Integrations**. Create a separate service identity for each connection at your issuer. Match **Subject** to the token's `sub` claim, select a profile, set a future expiry in local time, check **Orders**, then select **Grant access**. Repeat for the second row to run the example.

| Example subject | Profile | Allowed datasets | Intended use |
| --- | --- | --- | --- |
| `sample-reader` | Viewer | Orders | Read published metrics and dashboards through REST or the MCP client endpoint. |
| `sample-writer` | Data writer | Orders | Read the ingestion schema, validate and upsert batches and check their status through REST or the MCP admin endpoint. |

For assisted dashboard design, grant **Dashboard author** to a different
service subject and use the [authoring guide](proposals.md).
The endpoint accepts proposed layouts and returns no readings.

The optional **Quality monitor** profile grants [read-only event access](quality.md#connect-an-external-notifier) for selected datasets. Supply a separate API service identity for each notifier.

![Reader grant for Orders and the form for creating a separate data writer grant](screenshots/integrations.png)

Each subject can have one unrevoked grant across the installation. Use a distinct subject for another project. The identity provider issues access tokens with `kind=service`, a matching `sub` and an audience for the selected resource. **Grant access** records the permissions in MetricHarbor. It does not generate a token.

### Check service access

Open **Integrations → Check service access** as the project administrator.
Choose a published metric version. Check which Viewer and Data writer grants
include its dataset. Reopen this dialog after changing grants.

For the demo, choose **Orders** with code `volume`, set February 29, 2028 until
March 1 (exclusive), and select `north` for Store. Choose **Calculate and show
requests**. The portal uses your own session to show **20 orders**.
Run the GET request and the Client MCP tool with separate reader tokens for
the corresponding audiences. Compare the returned version, filters, unit
and value. With no Store filter the same period gives 25 orders.

Use the ingestion identifiers to check `get_dataset_schema` on Admin MCP
with the writer. Test revocation only on a disposable grant. The next writer
request should fail and the reader should still see 20. The guide never asks
for service tokens or sends a batch. Generated requests include the selected
filters, so keep them within the project audience.

### Connect a REST or MCP client

Use the full resource URL as the token audience. Send `Authorization: Bearer <access-token>` on each request. Configure an MCP client for **Streamable HTTP**, supply the endpoint and bearer header through its secret settings, then initialize the connection and list tools. Use a separate token for each audience.

| Interface | Local request base or endpoint | Required token audience | Local fixture resource |
| --- | --- | --- | --- |
| REST | `http://localhost:5080/api/v1` | `http://localhost:5080/api` | `api` |
| MCP reader | `http://localhost:5080/mcp/client` | `http://localhost:5080/mcp/client` | `mcp/client` |
| MCP author | `http://localhost:5080/mcp/author` | `http://localhost:5080/mcp/author` | `mcp/author` |
| MCP ingestion | `http://localhost:5080/mcp/admin` | `http://localhost:5080/mcp/admin` | `mcp/admin` |

For the local development stack only, a script can request a ten-minute token with `POST http://localhost:5090/fixture?sub=sample-reader&resource=api`. For MCP use the matching resource above and the corresponding subject. Outside the disposable stack use your trusted issuer and HTTPS.

### Verify both connections locally

Open **Online Store → Datasets → Orders** and copy the full browser URL. The project code is the first path segment. From the repository root with Node 24, replace the quoted argument below with that URL.

```sh
npm ci
node examples/local-access.mjs "http://localhost:5080/online-store/datasets/<datasetId>"
```

The [runnable example](../examples/local-access.mjs) obtains three short-lived tokens in memory. It sends a REST `GET /api/v1/projects/{projectId}/metrics/volume/values?from=2028-02-29&to=2028-03-01`, calls `query_metric` on the reader connection and calls `get_dataset_schema` on the ingestion connection. It prints no tokens and changes no observations. The original demo returns

```text
REST volume 25
MCP volume 25
MCP dataset Orders
```

For a standalone REST request in PowerShell, use the local demo reader to look up
the Online Store [project code](api.md#workspace-links). Then use the separate
service grant to read the metric. Both requests stay on the local demo stack.

```powershell
$reader = Invoke-RestMethod -Method Post -Uri 'http://localhost:5090/fixture?sub=reader&resource=api'
$directory = Invoke-RestMethod -Uri 'http://localhost:5080/api/v1/projects?slug=online-store' `
    -Headers @{ Authorization = "Bearer $($reader.access_token)" }
if ($directory.Count -ne 1 -or $directory[0].slug -ne 'online-store') {
    throw 'The demo reader needs access to Online Store.'
}
$projectId = [guid]$directory[0].id
$token = Invoke-RestMethod -Method Post -Uri 'http://localhost:5090/fixture?sub=sample-reader&resource=api'
$headers = @{ Authorization = "Bearer $($token.access_token)" }
$uri = "http://localhost:5080/api/v1/projects/$projectId/metrics/volume/values?from=2028-02-29&to=2028-03-01"
(Invoke-RestMethod -Uri $uri -Headers $headers).points
```

For HTTP 401 check the issuer, audience and token expiry. For 403 check the profile and grant expiry. For 404 check the project ID, publication, dataset scope and revocation. See the [API and MCP reference](api.md) for batch examples, tool arguments and revision headers.

### Review and revoke access

Return to **Integrations** and refresh to check **Last used**. Select **Revoke** and confirm to end access. Retire the corresponding credentials at your identity provider. For planned rotation, grant a separate replacement identity the minimum required scope, verify the new credentials with a read or validation call, switch the client, then revoke the old grant. Check the [rotation procedure](api.md) before disabling the old identity.

![Reader and writer grants with expiry, last use and individual Revoke buttons](screenshots/grants.png)

Open **Audit log** to review membership, public access and grant changes. Search for `role.editor`, `viewer.approve`, `viewer.disable` or `grant.issue` to find the steps above.

![Project audit log showing changes to a role, public access and integration grants](screenshots/audit.png)

[Back to MetricHarbor](../README.md)
