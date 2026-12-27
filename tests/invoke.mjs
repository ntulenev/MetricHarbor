import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

export async function invoke(origin, token, subject, channel, name, args) {
  const client = new Client({ name: "synthetic-check", version: "1.0.0" });
  const path = "mcp/" + channel;
  const authorization = "Bearer " + (await token(subject, path));
  try {
    await client.connect(
      new StreamableHTTPClientTransport(new URL("/" + path, origin), {
        requestInit: { headers: { authorization } },
      }),
    );
    const response = await client.callTool({ name, arguments: args });
    if (response.isError)
      throw Error(name + " " + JSON.stringify(response.structuredContent));
    return response.structuredContent;
  } finally {
    await client.close();
  }
}
