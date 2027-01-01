import { statistics } from "./statistics.mjs";
import { draftQuery, draftReading } from "../client/metric-draft.js";
import { starterPlan } from "../client/starter-design.js";
import { accessQuery, scopedGrants } from "../client/access-query.js";
import { verifySnapshots } from "./contracts.mjs";
import { checkLocalAccess } from "../examples/local-access.mjs";
import { versionTag } from "./version.mjs";
import assert from "node:assert/strict";
import { isolated } from "../build/isolated.mjs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createHash, randomUUID } from "node:crypto";
import { seed } from "../build/seed.mjs";
import { readFileSync } from "node:fs";

const setup = readFileSync("src/Persistence/Demo/setup.sql", "utf8");
const observations = `
  select slug, observed_at, row_key, payload, fingerprint
  from observations join projects using (project_id)
  join import_batches using (project_id, dataset_id, batch_id)
  order by slug, observed_at, row_key`;
let reference;
await isolated(async (host) => {
  await seed(host.origin, host.issuer);
  verifyReportRebinding(host.sql);
  reference = host.sql(observations);
  assert.equal(reference.split("\n").length, 84);
  assert.throws(() => host.sql(setup), /fresh local workspace/);
  await verify(host);
});

await isolated(async (host) => {
  host.sql(setup);
  assert.equal(host.sql(observations), reference);
  assert.equal(host.sql("select count(*) from widget_metrics"), "28");
  await verify(host, () => host.sql(setup));
});

async function verify({ origin, issuer, token, restart }, rerun) {
  const header = async (sub) => ({
    Authorization: "Bearer " + (await token(sub)),
  });
  const list = await (
    await fetch(origin + "/api/v1/projects", {
      headers: await header("editor"),
    })
  ).json();
  assert.deepEqual(
    list.map((p) => p.role),
    ["admin", "viewer"],
  );
  const store = origin + "/api/v1/projects/" + list[1].id;
  const deny = await fetch(store + "/dashboards", {
    method: "POST",
    headers: {
      ...(await header("editor")),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ name: "Refused" }),
  });
  assert.equal(deny.status, 403);
  const engineering = origin + "/api/v1/projects/" + list[0].id;
  const datasets = await (
    await fetch(engineering + "/datasets", {
      headers: await header("editor"),
    })
  ).json();
  const datasetId = datasets[0].id;
  const client = new Client({ name: "cross-project", version: "0.1.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(origin + "/mcp/admin"), {
      requestInit: {
        headers: {
          Authorization: "Bearer " + (await token("editor", "mcp/admin")),
        },
      },
    }),
  );
  const correction = (projectId, count) =>
    client.callTool({
      name: "upsert_rows",
      arguments: {
        projectId,
        datasetId,
        schemaVersion: 1,
        batchId: randomUUID(),
        rows: [
          {
            observedAt: "2028-02-29T08:00:00Z",
            team: "Platform",
            service: "Gateway",
            count,
            p75: 7,
          },
        ],
      },
    });
  const volume = async (prefix) => {
    const values = await fetch(
      prefix + "/metrics/volume/values?from=2028-02-29&to=2028-03-01",
      {
        headers: await header("editor"),
      },
    );
    return (await values.json()).points[0].value;
  };
  try {
    assert.equal(
      (await correction(list[0].id, 11)).structuredContent.updated,
      1,
    );
    rerun?.();
    assert.equal(await volume(engineering), 20);
    assert.equal(await volume(store), 25);
    assert.equal((await correction(list[1].id, 11)).isError, true);
    assert.equal(
      (await correction(list[0].id, 5)).structuredContent.updated,
      1,
    );
  } finally {
    await client.close();
  }
  const headers = {
    ...(await header("owner")),
    "Content-Type": "application/json",
  };
  const [orders] = await (await fetch(store + "/datasets", { headers })).json();
  for (const profile of ["viewer", "writer"]) {
    const subject = profile === "viewer" ? "sample-reader" : "sample-writer";
    const grant = await fetch(store + "/integrations", {
      method: "POST",
      headers,
      body: JSON.stringify({
        subject,
        profile,
        datasets: [orders.id],
        expires: new Date(Date.now() + 3600000).toISOString(),
      }),
    });
    assert.equal(grant.status, 201);
  }
  assert.deepEqual(
    await checkLocalAccess(
      origin + (rerun ? "/#" + list[1].id : "/" + list[1].slug) + "/datasets/" + orders.id,
      origin,
      issuer,
    ),
    { rest: 25, mcp: 25, dataset: orders.name },
  );
  if (!rerun) {
    const dimensions=["store","region"];
    const path=draftQuery({from:"2028-02-29",to:"2028-03-01",previewFilter:"store",
      previewValue:"north",breakdown:"region"},dimensions);
    const preview=await fetch(store+path,{method:"POST",headers,body:JSON.stringify({
      key:"preview_orders",name:"Order count",datasetId:orders.id,unit:"orders",valueField:"count",
      dimensions,precision:0,owner:"Editor",description:"Orders per store",aggregation:"sum"
    })});
    assert.equal(preview.status,200);
    const reading=draftReading(await preview.json(),"sum",true);
    assert.equal(reading.caption,"20 orders");
    assert.deepEqual(reading.rows.map(row=>Number(row[2])).sort((a,b)=>a-b),[8,12]);
    await queryRegression(origin,token,list[1].id,store,headers);
    await statistics(origin,token,list[1].id,store,headers);
    await verifyStarter(store,headers,await header("editor"),"store");
    await verifyStarter(engineering,headers,await header("editor"),"team");
    await verifyServiceAccess(origin,token,list[1].id,store,headers,orders);
  }
  await restart(true);
  const response = await fetch(origin + "/api/v1/projects");
  assert.equal(response.status, 200);
  const projects = await response.json();
  assert.equal((await (await fetch(origin + "/api/v1/me")).json()).tag, versionTag);
  assert.equal(
    (await (await fetch(origin + "/version")).json()).tag,
    versionTag,
  );
  const html=await (await fetch(origin + "/")).text();
  for(const path of ["/","/index.html","/online-store","/engineering/reports","/engineering/reports/summary","/projects/admin"]){
    const shell=await fetch(origin+path);
    assert.equal(shell.status,200);
    assert.equal(await shell.text(),html);
    assert.match(shell.headers.get("cache-control"),/no-cache/);
    const shellTiming=/^app;dur=\d+\.\d+$/;
    assert.match(shell.headers.get("server-timing"),shellTiming);
    const cached=await fetch(origin+path,{headers:{"if-none-match":shell.headers.get("etag")}});
    assert.equal(cached.status,304);
    assert.match(cached.headers.get("server-timing"),shellTiming);
  }
  for(const path of ["/missing.css","/api/v1/missing","/public/nothing","/health/missing","/openapi/missing"]){
    const missing=await fetch(origin+path);
    assert.ok(missing.status>=400);
    assert.doesNotMatch(missing.headers.get("content-type")||"",/text\/html/);
  }
  const versioned=html.match(/\/app\.js\?v=[0-9a-f]{64}/)?.[0];
  assert.ok(versioned);
  assert.match((await fetch(origin+versioned)).headers.get("cache-control"),/immutable/);
  const main=await (await fetch(origin + "/app.js")).text();
  assert.match(main,/MetricHarbor/);
  const engine=main.match(/chart-engine\.js\?v=[0-9a-f]{64}/)?.[0];
  assert.ok(engine);
  const module=await fetch(origin+"/"+engine);
  assert.equal(module.status,200);
  assert.match(module.headers.get("content-type"),/javascript/);
  assert.match(module.headers.get("cache-control"),/immutable/);
  const grid=main.match(/designer-grid\.js\?v=[0-9a-f]{64}/)?.[0];
  assert.ok(grid);
  const designer=await fetch(origin+"/"+grid);
  assert.equal(designer.status,200);
  assert.match(designer.headers.get("cache-control"),/immutable/);
  assert.match(designer.headers.get("content-type"),/javascript/);
  assert.match(main,/workspace\.js\?v=[0-9a-f]{64}/);
  assert.match(html,/ui\.js\?v=[0-9a-f]{64}/);
  for(const path of ["app.js","app.css","ui.js","workspace.js","chart-engine.js","designer-grid.js"]){
    const url=origin+"/"+path;
    const file=await fetch(url);
    assert.equal(file.headers.has("server-timing"),false);
    assert.equal(file.headers.get("cache-control"),"no-cache");
    const digest=createHash("sha256").update(new Uint8Array(await file.arrayBuffer())).digest("hex");
    const stale=(digest[0]==="a"?"b":"a")+digest.slice(1);
    assert.equal((await fetch(url+"?v="+stale)).headers.get("cache-control"),"no-cache");
    assert.match((await fetch(url+"?v="+digest)).headers.get("cache-control"),/immutable/);
  }
  assert.match(await (await fetch(origin + "/app.css")).text(), /grid-stack/);
  assert.equal(projects.length, 2);
  const volumes = [];
  for (const project of projects) {
    const prefix = origin + "/api/v1/projects/" + project.id;
    const selected=await (await fetch(origin+"/api/v1/projects?slug="+project.slug)).json();
    assert.deepEqual(selected.map(p=>p.id),[project.id]);
    const publications=await (await fetch(prefix + "/dashboards")).json();
    const board=publications[0];
    const names=await fetch(prefix+"/dashboards/names?limit=1&cursor=0");
    assert.equal(names.status,200);
    assert.deepEqual(await names.json(),[{id:board.id,name:board.design.name}]);
    const series = await (
      await fetch(
        prefix + "/metrics/volume/values?from=2028-02-29&to=2028-03-01",
      )
    ).json();
    const seeded=publications.find(b=>b.design.name===(project.slug==="engineering"?"Delivery overview":"Sales overview"));
    assert.equal(seeded.design.pages.length, 2);
    assert.equal((await fetch(prefix + "/datasets")).status, 403);
    assert.equal((await fetch(prefix + "/dashboards?draft=true")).status, 403);
    assert.equal(
      (await fetch(prefix + "/dashboards", { method: "POST" })).status,
      403,
    );
    volumes.push([series.unit, series.points[0].value]);
  }
  assert.deepEqual(volumes, [
    ["releases", 14],
    ["orders", 25],
  ]);
  assert.equal(
    (await fetch(origin + "/mcp/client", { method: "POST" })).status,
    403,
  );
  console.log("Isolated read-only demonstration passed");
}

async function verifyServiceAccess(origin,token,projectId,store,headers,dataset){
  const get=async path=>(await fetch(store+path,{headers})).json();
  const catalog=await get("/metric-discovery?limit=200");
  const published=catalog.find(m=>m.key==="volume"&&m.publications.length);
  const metric=await get("/metrics/volume?version="+published.version);
  assert.equal(metric.schema.id,dataset.id);
  const grants=await get("/integrations");
  assert.deepEqual(scopedGrants(grants,dataset.id),[["sample-reader"],["sample-writer"]]);
  const writer=grants.find(g=>g.profile==="writer");
  const period={from:"2028-02-29",to:"2028-03-01"};
  const {rest,tool}=accessQuery(projectId,metric,period,new Map([["filter.store",["north"]]]));
  const publication=published.publications.find(b=>b.name==="Sales overview");
  assert.ok(publication,"The seeded sales dashboard must publish the volume metric");
  const board=await get("/dashboards/"+publication.dashboard);
  const page=board.design.pages.find(p=>p.name==="Overview");
  const kpi=page.sections.flatMap(s=>s.widgets).find(w=>w.type==="kpi"&&
    w.metricId===metric.id&&w.metricVersion===metric.version);
  assert.ok(kpi?.filterField,"The published volume KPI must have a linked store filter");
  const params=new URLSearchParams({...period,publication:board.revision,["filter."+kpi.filterField]:"north"});
  const pageData=await get("/dashboards/"+board.id+"/pages/"+page.id+"/series?"+params);
  const expected=pageData[kpi.id];
  assert.equal(expected.points[0].value,20);
  assert.equal(expected.unit,"orders");
  const auth=async subject=>({Authorization:"Bearer "+await token(subject),"Content-Type":"application/json"});
  const readerAuth=await auth("sample-reader"),writerAuth=await auth("sample-writer");
  const batch={mode:"upsert",batchId:randomUUID(),schemaVersion:dataset.version,
    rows:[{observedAt:"2028-02-29T08:00:00Z",store:"north",region:"Coast",count:12,revenue:384}]};
  const send=(identity,data)=>fetch(store+"/datasets/"+dataset.id+"/imports",{
    method:"POST",headers:identity,body:JSON.stringify(data)});
  assert.equal((await send(readerAuth,batch)).status,403);
  const validate=async data=>(await fetch(store+"/datasets/"+dataset.id+"/imports/validate",{
    method:"POST",headers:writerAuth,body:JSON.stringify(data)})).json();
  const invalid=await validate({...batch,rows:[{...batch.rows[0],count:"bad"},{...batch.rows[0],count:"bad"}]});
  assert.deepEqual(invalid.issues.map(i=>i.row),[1,2]);
  assert.ok(invalid.issues.every(i=>i.field==="count"));
  for(let i=0;i<2;i++)assert.ok((await send(writerAuth,batch)).ok);
  const forecast=await validate({...batch,batchId:randomUUID()});
  assert.equal(forecast.updated,0);
  assert.equal(forecast.unchanged,1);
  assert.equal(forecast.inserted,0);
  const reader=new Client({name:"service-check",version:"0.1.0"});
  await reader.connect(new StreamableHTTPClientTransport(new URL("/mcp/client",origin),{
    requestInit:{headers:{Authorization:"Bearer "+await token("sample-reader","mcp/client")}}
  }));
  async function check(){
    const response=await fetch(origin+rest,{headers:readerAuth});
    assert.equal(response.status,200);
    const result=await reader.callTool(tool);
    assert.ok(!result.isError);
    for(const actual of [await response.json(),result.structuredContent]){
      for(const field of ["version","unit","precision","from","to","filters","points"])
        assert.deepEqual(actual[field],expected[field],field);
    }
  }
  try{
    assert.ok(!(await reader.listTools()).tools.some(t=>t.name==="upsert_rows"));
    const denied=await reader.callTool({name:"upsert_rows",arguments:{
      projectId,datasetId:dataset.id,batchId:randomUUID(),schemaVersion:dataset.version,rows:batch.rows
    }});
    assert.equal(denied.isError,true);
    assert.equal(denied.structuredContent.code,"forbidden");
    await check();
    const revoke=await fetch(store+"/integrations/"+writer.id+"/revoke",{method:"POST",
      headers:{...headers,"If-Match":String(writer.revision)},body:"{}"});
    assert.equal(revoke.status,200);
    assert.equal((await send(writerAuth,{...batch,batchId:randomUUID()})).status,404);
    await check();
  }finally{await reader.close();}
  console.log("Dashboard, REST and Client MCP agree on 20 orders before and after writer revocation");
}

async function verifyStarter(project,headers,member,dimension){
  const get=async(path,auth=headers)=>(await fetch(project+path,{headers:auth})).json();
  const metric=(await get("/metrics")).find(m=>m.key==="volume");
  const field=metric.schema.fields.find(f=>f.key===dimension);
  const plan=starterPlan(metric,{name:"Daily review",dimension:field.id,
    from:"2028-02-28",to:"2028-03-01"},randomUUID());
  const before=await get("/dashboards",member);
  const send=async(path,body,revision,method="POST")=>{
    const response=await fetch(project+path,{method,headers:{...headers,
      ...(revision?{"If-Match":String(revision)}:{})},body:JSON.stringify(body)});
    const result=await response.json();
    assert.ok(response.ok,path+" "+response.status+" "+JSON.stringify(result.error??result.code));
    return result;
  };
  const review=await send("/dashboards/templates/preview",plan);
  assert.equal(review.readings.length,4);
  assert.equal(review.readings[0].unit,metric.unit);
  const {dashboard}=await send("/dashboards/templates/apply",plan,review.audienceRevision);
  const [overview,details]=dashboard.design.pages;
  const [kpi,trend,bar]=overview.sections[0].widgets;
  assert.equal(kpi.filterField,field.id);
  assert.equal(bar.filterField??null,null);
  assert.deepEqual(bar.detail,{dashboard:dashboard.id,page:details.id});
  trend.layout.y=14;
  const route="/dashboards/"+dashboard.id+"/draft";
  await send(route,dashboard.design,dashboard.revision,"PUT");
  const saved=(await get(route)).design.pages[0].sections[0].widgets.find(w=>w.id===trend.id);
  assert.equal(saved.layout.y,14);
  assert.equal(saved.metricId,metric.id);
  assert.equal(saved.metricVersion,metric.version);
  assert.equal(saved.filterField,field.id);
  assert.deepEqual(await get("/dashboards",member),before);
}

async function queryRegression(origin,token,projectId,store,headers){
  const tools=[];
  for(const [resource,subject] of [["admin","sample-writer"],["client","sample-reader"],["author","draft-helper"]]){
    const client=new Client({name:"contract-check",version:"0.1.0"});
    const audience="mcp/"+resource;
    await client.connect(new StreamableHTTPClientTransport(new URL("/"+audience,origin),{
      requestInit:{headers:{Authorization:"Bearer "+await token(subject,audience)}}
    }));
    try{
      tools.push((await client.listTools()).tools);
      if(resource!=="client")continue;
      const period={from:"2028-02-29",to:"2028-03-01"};
      const query=values=>client.callTool({name:"query_metric",arguments:{
        projectId,metricKey:"volume",...period,filters:{store:values}
      }});
      for(const values of ["north",["north"],["south","north","south"]]){
        const search=new URLSearchParams(period);
        for(const v of [values].flat())search.append("filter.store",v);
        const response=await fetch(store+"/metrics/volume/values?"+search,{headers});
        assert.equal(response.status,200);
        const expected=await response.json();
        const actual=await query(values);
        assert.ok(!actual.isError);
        for(const key of ["version","unit","from","to","filters","anyOf","lastImportedAt","points"])
          assert.deepEqual(actual.structuredContent[key],expected[key],key);
        assert.equal(expected.points[0].value,values.length===3?25:20);
      }
      for(const invalid of [[],[1],[null],Array(51).fill("north")])
        assert.equal((await query(invalid)).isError,true);
    }finally{await client.close();}
  }
  const api=await (await fetch(origin+"/openapi/v1.json")).json();
  delete api.servers;
  verifySnapshots(api,...tools);
}

// Exercise only the restore worker's identity mapping in a disposable session.
function verifyReportRebinding(sql){
  const script=readFileSync("src/Persistence/Operations/restore.sql","utf8");
  const end=script.search(/^begin;\s*$/m);
  assert.ok(end>0);
  const target={Value:randomUUID()},field={Value:randomUUID()};
  const definition={Compact:true,Sections:[{Year:2028,Widgets:[
    {Record:target,WholeMonths:true,Filters:[field]},{Id:target,FilterField:field}
  ]}]};
  const item={type:"dashboard_revisions",value:{definition}};
  const restored=JSON.parse(sql(`begin;
    create temporary table transfer(doc jsonb);
    insert into transfer values ('${JSON.stringify(item)}'::jsonb);
    ${script.slice(0,end)}
    select pg_temp.rebind(v->'definition') from parts;
    rollback;`));
  const [chart,table]=restored.Sections[0].Widgets;
  assert.ok(restored.Compact&&chart.WholeMonths);
  assert.equal(restored.Sections[0].Year,2028);
  assert.notEqual(table.Id.Value,target.Value);
  assert.notEqual(table.FilterField.Value,field.Value);
  assert.ok(table.Id.Value&&table.FilterField.Value);
  assert.deepEqual(chart.Record,table.Id);
  assert.deepEqual(chart.Filters,[table.FilterField]);
}
