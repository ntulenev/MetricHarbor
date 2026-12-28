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
  await exerciseContract(api,origin,token);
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

async function exerciseContract(api,origin,token) {
  const root = "/api/v1/projects/{projectId}";
  assert.equal(api.components.securitySchemes.Bearer.scheme,"bearer");
  for (const [path, methods] of Object.entries(api.paths)) {
    if (!path.startsWith("/api/v1/")) continue;
    for (const [verb, operation] of Object.entries(methods)) {
      assert.deepEqual(operation.security,[{Bearer:[]}]);
      for (const code of [400,401,403,404,409,412,413,422,428]) {
        assert.equal(operation.responses[code].$ref,"#/components/responses/Error"+code);
      }
      const result = operation.responses[201] || operation.responses[200];
      if (verb !== "delete" || !path.endsWith("{rowId}"))
        assert.ok(result.content?.["application/json"]?.schema,path+" "+verb);
      if (operation.responses[201]) assert.ok(result.headers.Location);
    }
  }
  for(const [,kind,id] of JSON.stringify(api).matchAll(/"#\/components\/(\w+)\/([^"]+)"/g))
    assert.ok(api.components[kind]?.[id],"Unresolved "+kind+"/"+id);
  const actions=Object.keys(api.paths).filter(path=>path.startsWith(root+"/workspace/"));
  assert.equal(actions.length,35);
  const correct=api.paths[root+"/workspace/correct/{request}"].post;
  const request=correct.requestBody.content["application/json"].schema;
  assert.ok(request.required.includes("changes"));
  assert.ok(request.properties.changes.items.required.includes("value"));
  assert.ok(correct.responses[200].content["application/json"].schema.required.includes("count"));
  assert.match(correct.description,/editor/);
  const draft = api.paths[root+"/dashboards/{id}/draft"].put;
  assert.ok(draft.parameters.some(p=>p.in==="header" && p.name==="If-Match" && p.required));
  assert.ok(draft.responses[200].headers.ETag);
  const auth = {authorization:"Bearer "+await token("owner")};
  const projects = await (await fetch(origin+"/api/v1/projects",{headers:auth})).json();
  const url = root+"/metrics/{key}/values";
  const args = {projectId:projects.find(p=>p.slug==="store").id,key:"volume",from:"2028-02-29",to:"2028-03-01"};
  let path = url;
  const query = new URLSearchParams();
  for(const parameter of api.paths[url].get.parameters.filter(p=>p.required)){
    const value = args[parameter.name];
    assert.ok(value,parameter.name);
    if(parameter.in==="path") path=path.replace("{"+parameter.name+"}",encodeURIComponent(value));
    if(parameter.in==="query") query.set(parameter.name,value);
  }
  const response = await fetch(origin+path+"?"+query,{headers:auth});
  assert.equal(response.status,200);
  assert.equal(typeof (await response.json()).points[0].exactValue,"string");
}
