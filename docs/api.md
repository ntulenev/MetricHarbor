# HTTP and MCP contracts

Use TLS with a trusted OIDC issuer outside the disposable development stack. REST accepts an access token with audience `{origin}/api`. A browser uses a server-side ticket and submits the value of `GET /api/v1/me`'s csrf field in X-CSRF for changes. Interactive identities use the issuer and subject pair, with display name as a label only. Machine tokens must carry the signed claim `kind=service` and a dedicated subject. Never give a service a human identity.

Browse [/openapi/v1.json](http://localhost:5080/openapi/v1.json) on the development host. All resource paths below follow `/api/v1/projects/{projectId}`. Use UUIDs for identifiers. List endpoints accept a zero-based integer cursor and limit (default 50, maximum 200). Use the quoted ETag as If-Match for edits and publication. A stale write returns 412 and a missing precondition returns 428. Fetch the new state before trying again.

## Delivery

Define a dataset with time grain instant and calendar UTC. Add a required text row key `store` and a required number `count`. Time is always a separate key component named `observedAt` in UTC. POST the following body first to `/datasets/{id}/imports/validate`, then to `/datasets/{id}/imports`.

```json
{
  "batchId": "c637b416-f5ad-40d0-b721-a17ca144ca21",
  "schemaVersion": 1,
  "mode": "upsert",
  "rows": [
    {"observedAt":"2028-02-29T08:00:00Z","store":"north","count":12},
    {"observedAt":"2028-02-29T18:00:00Z","store":"north","count":8}
  ]
}
```

A successful first submission returns accepted with inserted 2, updated 0 and rejected 0. Repeat with the same typed payload to retrieve the original receipt. Use a new batch ID for a correction. Append refuses existing observation keys. Validation does not reserve a batch ID. A delivery is bounded by 1,000 observations and a 2 MiB request. Expected invalid types report `invalid_field_type` with a one-based row and field. A failed delivery leaves all observations unchanged.

For manual POST or PATCH, use the flat row object as body and `?schemaVersion=1`. PATCH requires the original observation time and key values. Changing the key requires an explicit deletion and new observation. Add an optional field at `/datasets/{id}/schema-versions`. Use a new dataset for breaking schema changes.

## Published read

Define `volume` as sum of count with unit orders and dimension store. Publish a dashboard using that metric. The path `/metrics/volume/values?from=2028-02-29&to=2028-03-01&interval=day&filter.store=north` returns 20 for the sample. The start is inclusive and the end exclusive, in the dataset's time zone. Use version to request an older published definition. The catalog offers sum, countRows, avg, min, max, last and prepared. A prepared value requires exactly one non-null value per group.

## Streamable HTTP

Use a distinct bearer token per resource. Each endpoint advertises protected-resource metadata at `/.well-known/oauth-protected-resource` followed by its path. The configured issuer publishes its own discovery metadata. Use the SDK initialize and tools/list calls to obtain the live input schemas.

| Endpoint and audience suffix | Tool | Required arguments beyond projectId |
| --- | --- | --- |
| /mcp/admin | get_dataset_schema | datasetId |
| /mcp/admin | validate_batch, upsert_rows | datasetId, batchId, schemaVersion, rows |
| /mcp/admin | get_import_status | datasetId, batchId |
| /mcp/client | list_dashboards, list_metrics | None |
| /mcp/client | describe_metric | metricKey |
| /mcp/client | query_metric | metricKey, from, to |
| /mcp/client | get_widget_data | dashboardId, widgetId, from, to |

Pass optional filters as an object, for example `{"store":"north"}`. Client calls only see published definitions. For query_metric, optional interval, version and groupBy select grouping and definition. For upsert_rows omit mode. Tool results contain structuredContent and text. Domain refusals set isError and include a stable code, for example `{"code":"invalid_field_type","row":2,"field":"count"}`. Hidden projects and unassigned datasets return not_found. A wrong audience returns HTTP 401 before tool dispatch.

In development only, create a writer grant in Integrations for a new subject such as `loader`, pick the allowed datasets and set a future expiry. Issue the matching short-lived local token with `POST http://localhost:5090/fixture?sub=loader&resource=mcp/admin` from a local script. Issue a separate viewer identity for `mcp/client`. Revoke and disable the old provider credentials when rotating. See tests/tools.mjs for a complete SDK exchange.
