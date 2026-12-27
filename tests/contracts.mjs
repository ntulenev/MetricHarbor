import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";

function compare(name, snapshot) {
  const path = "docs/" + name + ".json";
  const json = JSON.stringify(snapshot, null, 2) + "\n";
  if (process.env.UPDATE_CONTRACTS === "1") writeFileSync(path, json);
  else
    assert.deepEqual(
      JSON.parse(json),
      JSON.parse(readFileSync(path, "utf8")),
      path,
    );
}

export async function contracts(origin, token, admin, client) {
  const api = await (await fetch(origin + "/openapi/v1.json")).json();
  delete api.servers;
  assert.ok(api.paths["/api/v1/projects"]);
  compare("openapi", api);
  const schema = (tools) =>
    Object.fromEntries(tools.map((t) => [t.name, t.inputSchema]));
  compare("mcp", { admin: schema(admin), client: schema(client) });
  for (const name of ["api", "mcp/admin", "mcp/client"]) {
    const path = origin + "/.well-known/oauth-protected-resource/" + name;
    const metadata = await (await fetch(path)).json();
    assert.equal(metadata.resource, origin + "/" + name);
    assert.equal(metadata.authorization_servers.length, 1);
    const refused = await fetch(
      origin + "/" + (name === "api" ? "api/v1/me" : name),
      {
        method: name === "api" ? "GET" : "POST",
        headers: {
          authorization:
            "Bearer " +
            (await token("loader", name === "api" ? "mcp/admin" : "api")),
        },
      },
    );
    assert.equal(refused.status, 401);
    assert.ok(refused.headers.get("www-authenticate").includes(path));
  }
}
