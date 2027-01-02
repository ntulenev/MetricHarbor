import assert from "node:assert/strict";
import SwaggerParser from "@apidevtools/swagger-parser";
import {responseReader} from "./response-reader.mjs";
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

export async function contracts(origin, token, admin, client, author) {
  const api = await (await fetch(origin + "/openapi/v1.json")).json();
  delete api.servers;
  assert.ok(api.paths["/api/v1/projects"]);
  // Resolution mutates the parser input. Keep the serialized contract unmodified.
  await SwaggerParser.validate(structuredClone(api),{resolve:{external:false}});
  await exerciseContract(api,origin,token);
  verifySnapshots(api,admin,client,author);
  await verifyResources(origin,token,api);
}

export function verifySnapshots(api,admin,client,author){
  compare("openapi", api);
  const schema = (tools) =>
    Object.fromEntries(tools.map((t) => [t.name, t.inputSchema]));
  compare("mcp", { admin: schema(admin), client: schema(client), author: schema(author) });
}

async function verifyResources(origin,token,api){
  for (const name of ["api", "mcp/admin", "mcp/client", "mcp/author"]) {
    const path = origin + "/.well-known/oauth-protected-resource/" + name;
    const metadata = responseReader(api,"/.well-known/oauth-protected-resource/"+name)(
      await (await fetch(path)).text());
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
  const headers=(suffix,method="get")=>api.paths[root+suffix][method].responses[200].headers??{};
  for(const [suffix,required] of [
    ["/dashboards/templates/preview",[]],["/dashboards/templates/apply",["If-Match"]],
    ["/reviews/{view}/preview",["If-Match"]],["/metrics/preview",["from","to"]],
    ["/dashboards/{id}/pages/{page}/preview",["If-Match","from","to"]]]){
    const op=api.paths[root+suffix].post;
    assert.deepEqual(op.parameters.filter(p=>p.required&&p.in!=="path").map(p=>p.name).sort(),required,suffix);
    if(required.includes("If-Match"))assert.ok(op.parameters.some(p=>p.in==="header"&&p.name==="If-Match"));
    if(!required.includes("from"))assert.ok(!headers(suffix,"post").ETag);
  }
  const extend=api.paths[root+"/quality/rules/{dataset}/history"].post.parameters;
  assert.ok(extend.some(p=>p.name==="If-Match"&&p.in==="header"&&p.required));
  assert.ok(!extend.some(p=>["cursor","limit"].includes(p.name)));
  for(const path of ["/api/v1/portfolio",root+"/metric-discovery"]){
    const params=api.paths[path].get.parameters;
    for(const name of ["cursor","limit"])assert.ok(params.some(p=>p.name===name&&p.in==="query"));
  }
  const batchSchema=api.components.schemas.BatchInput;
  assert.equal(batchSchema.additionalProperties,false);
  assert.equal(batchSchema.properties.schemaVersion.minimum,1);
  const {mode,rows}=batchSchema.properties;
  assert.deepEqual(mode.enum,["append","upsert"]);
  assert.equal(mode.default,"upsert");
  assert.deepEqual([rows.minItems,rows.maxItems],[1,1000]);
  assert.deepEqual(rows.items.required,["observedAt"]);
  const instant=new RegExp(rows.items.properties.observedAt.pattern);
  assert.ok(instant.test("2028-02-29T12:00:00.123456Z"));
  assert.ok(!instant.test("2028-02-29T12:00:00.1234567Z"));
  const pins=api.components.schemas.PortfolioRequest.properties.selections;
  assert.deepEqual([pins.minItems,pins.maxItems],[1,5]);
  const discovery=api.paths[root+"/metric-discovery"].get.responses[200].content["application/json"].schema;
  for(const key of ["key","version","publications"])assert.ok(discovery.items.required.includes(key));
  assert.equal(discovery.items.properties.publications.items.properties.dashboard.format,"uuid");
  assert.ok(headers("/views/{id}").ETag);
  assert.ok(headers("/public-approvals/preview","post").ETag);
  assert.ok(headers("/editions/{id}","post").ETag);
  assert.ok(!headers("/sharing-inventory").ETag);
  assert.ok(!headers("/public-approvals/{id}/widgets/{widget}/choices/{field}").ETag);
  const publicRoot=root.replace("/api/v1/","/public/v2/");
  assert.ok(!api.paths[publicRoot+"/metrics/{key}/values"]);
  assert.ok(api.paths[root+"/public-approvals"].put);
  for(const path of ["/dashboards/{id}/widgets/{widgetId}/choices/{field}","/dashboards/{id}/pages/{page}/series",
    "/dashboards/{id}/widgets/{widgetId}/data"]){
    const op=api.paths[publicRoot+path].get;
    assert.deepEqual(op.security??[],[]);
    assert.match(op.description,/filter/);
    for(const name of ["from","to"])
      assert.ok(op.parameters.some(p=>p.name===name&&p.required&&p.schema.format==="date"));
  }
  const actions=Object.keys(api.paths).filter(path=>path.startsWith(root+"/workspace/"));
  assert.equal(actions.length,35);
  const correct=api.paths[root+"/workspace/correct/{request}"].post;
  const request=correct.requestBody.content["application/json"].schema;
  assert.ok(request.required.includes("changes"));
  assert.ok(request.properties.changes.items.required.includes("value"));
  assert.ok(correct.responses[200].content["application/json"].schema.required.includes("count"));
  assert.match(correct.description,/editor/);
  for(const name of ["FieldKey","BatchId","QualityIssueId"])
    assert.equal(api.components.schemas[name].type,"string","Optional references handle null at the property");
  const draft = api.paths[root+"/dashboards/{id}/draft"].put;
  assert.ok(draft.parameters.some(p=>p.in==="header" && p.name==="If-Match" && p.required));
  assert.ok(draft.responses[200].headers.ETag);
  const auth = {authorization:"Bearer "+await token("owner")};
  const projects = await (await fetch(origin+"/api/v1/projects",{headers:auth})).json();
  const projectId=projects.find(p=>p.slug==="store").id;
  const catalog=await (await fetch(origin+root.replace("{projectId}",projectId)+"/metric-discovery",{headers:auth})).json();
  const published=catalog.find(m=>m.publications.length&&m.key==="volume");
  for(const field of discovery.items.required)assert.ok(field in published,field);
  const selection=Object.fromEntries(pins.items.$ref?api.components.schemas.PortfolioSelection.required.map(
    key=>[key,{project:projectId,dashboard:published.publications[0].dashboard,...published}[key]]):[]);
  const read=await fetch(origin+"/api/v1/portfolio/read",{method:"POST",headers:{...auth,"content-type":"application/json"},
    body:JSON.stringify({from:"2028-02-29",to:"2028-03-01",selections:[selection],disjoint:false})});
  assert.equal(read.status,200);
  const portfolioRow=(await read.json()).rows[0];
  assert.deepEqual(portfolioRow.selection,selection);
  const schemas=api.components.schemas;
  const resolveSchema=s=>schemas[s.$ref.split("/").at(-1)];
  const envelope=resolveSchema(api.paths["/api/v1/portfolio/read"].post.responses[200]
    .content["application/json"].schema);
  const definition=resolveSchema(envelope.properties.rows.items).properties.definition;
  assert.equal(definition.$ref,"#/components/schemas/ReaderDefinition");
  for(const [sample,type] of [[portfolioRow.definition,"ReaderDefinition"],
      [portfolioRow.definition.schema,"ReaderSchema"],
      ...portfolioRow.definition.schema.fields.map(field=>[field,"ReaderDimension"])]){
    for(const key of schemas[type].required)assert.ok(key in sample,type+"."+key);
    for(const key of Object.keys(sample))assert.ok(key in schemas[type].properties,type+"."+key);
  }
  for(const endpoint of ["health","access-review","migration-panel"]){
    const route=root+"/workspace/"+endpoint;
    const def=api.paths[route].get.responses[200].content["application/json"].schema;
    const report=await (await fetch(origin+route.replace("{projectId}",projectId),{headers:auth})).json();
    for(const key of def.required){
      assert.ok(key in report,key);
      const item=def.properties[key]?.items;
      if(item)for(const row of report[key])for(const field of item.required)
        assert.ok(field in row,endpoint+"."+key+"."+field);
    }
  }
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
