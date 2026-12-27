import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

// The local fixture issues tokens only for the disposable development stack.
// Only the two IDs come from the pasted URL. Never send a token to a pasted host.
export async function checkLocalAccess(datasetUrl, origin = "http://localhost:5080", issuer = "http://localhost:5090") {
  const [, projectId, datasetId] = new URL(datasetUrl).hash.match(
    /^#([0-9a-f-]{36})\/datasets\/([0-9a-f-]{36})(?:\/.*)?$/i,
  ) ?? [];
  if (!projectId || !datasetId)
    throw Error("Copy the full URL from Online Store → Datasets → Orders.");
  for (const address of [origin, issuer]) {
    const url = new URL(address);
    if (url.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(url.hostname))
      throw Error("This example requires the local development stack.");
  }

  async function headers(sub, resource) {
    const response = await fetch(issuer + "/fixture?" + new URLSearchParams({ sub, resource }), {
      method: "POST",
    });
    if (!response.ok) throw Error("Local issuer rejected " + resource + " with HTTP " + response.status);
    const token = (await response.json()).access_token;
    return { Authorization: "Bearer " + token };
  }

  async function call(resource, subject, name, args) {
    const client = new Client({ name: "local-example", version: "0.2.0" });
    try {
      await client.connect(new StreamableHTTPClientTransport(new URL("/" + resource, origin), {
        requestInit: { headers: await headers(subject, resource) },
      }));
      const result = await client.callTool({ name, arguments: { projectId, ...args } });
      if (result.isError) throw Error(name + " failed. Check the " + subject + " grant and dataset.");
      return result.structuredContent;
    } finally {
      await client.close();
    }
  }

  const period = { from: "2028-02-29", to: "2028-03-01" };
  const path = "/api/v1/projects/" + projectId + "/metrics/volume/values?";
  const response = await fetch(origin + path + new URLSearchParams(period), {
    headers: await headers("sample-reader", "api"),
  });
  if (!response.ok) throw Error("REST returned HTTP " + response.status + ". Check the sample-reader grant.");
  const rest = await response.json();
  const client = await call("mcp/client", "sample-reader", "query_metric", { metricKey: "volume", ...period });
  const schema = await call("mcp/admin", "sample-writer", "get_dataset_schema", { datasetId });
  return { rest: rest.points[0]?.value, mcp: client.points[0]?.value, dataset: schema.name };
}

if (import.meta.main) {
  if (!process.argv[2]) throw Error('Usage: node examples/local-access.mjs "<Orders dataset URL>"');
  const result = await checkLocalAccess(process.argv[2]);
  console.log("REST volume", result.rest);
  console.log("MCP volume", result.mcp);
  console.log("MCP dataset", result.dataset);
}
