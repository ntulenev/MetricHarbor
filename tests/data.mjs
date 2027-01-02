import {rateChecks} from "./rates.mjs";
import {checkDays} from "./daily-totals.mjs";
import { correctionChecks } from "./corrections.mjs";
import { importChecks } from "./ingestion.mjs";
import { checkTools } from "./tools.mjs";
import assert from "node:assert/strict";
import { isolated } from "../build/isolated.mjs";
import { randomUUID } from "node:crypto";
await isolated(async ({ origin, token, restart, sql }) => {
  const bearer = await token("owner");
  async function api(
    path,
    body,
    status = 200,
    method = body ? "POST" : "GET",
    rev,
  ) {
    const res = await fetch(origin + "/api/v1" + path, {
      method,
      headers: {
        authorization: "Bearer " + bearer,
        "content-type": "application/json",
        ...(rev ? { "if-match": String(rev) } : {}),
      },
      body: JSON.stringify(body),
    });
    if (status === 201) {
      assert.ok(res.headers.get("location"), path);
      assert.match(res.headers.get("etag"), /^"[0-9]+"$/);
      assert.equal(
        (
          await fetch(new URL(res.headers.get("location"), origin), {
            headers: { authorization: "Bearer " + bearer },
          })
        ).status,
        200,
        path,
      );
    }
    const data = await res.json().catch(() => ({}));
    assert.equal(res.status, status, path + " " + JSON.stringify(data));
    if (status >= 400) {
      assert.match(
        res.headers.get("content-type"),
        /application\/problem\+json/,
      );
      assert.equal(data.status, status);
      assert.ok(data.code && data.traceId);
    }
    return data;
  }
  const admin = (await api("/me")).account.id;
  const project = await api(
    "/projects",
    { admin, slug: "store", name: "Online Store" },
    201,
  );
  const p = "/projects/" + project.id;
  const dataset = await api(
    p + "/datasets",
    {
      name: "Orders",
      key: "orders",
      timeZone: "UTC",
      grain: "instant",
      fields: [
        {
          name: "Store",
          key: "store",
          type: "text",
          required: true,
          keyPart: true,
        },
        {
          name: "Count",
          key: "count",
          type: "number",
          required: true,
          keyPart: false,
        },
      ],
    },
    201,
  );
  const d = p + "/datasets/" + dataset.id;
  await api(d + "/rows?limit=201", undefined, 400);
  await api(d, { name: "Test" }, 428, "PATCH");
  await api(d, { name: "Test" }, 400, "PATCH", '"1');
  const rows = [
    { observedAt: "2028-02-29T08:00:00Z", store: "north", count: 12 },
    { observedAt: "2028-02-29T18:00:00Z", store: "north", count: 8 },
  ];
  const batch = {
    batchId: randomUUID(),
    schemaVersion: 1,
    mode: "upsert",
    rows,
  };
  const send = (b, status = 200) => api(d + "/imports", b, status);
  await api(d + "/imports/validate", batch);
  assert.equal((await api(d + "/rows")).length, 0);
  const receipt = await send(batch);
  assert.equal(receipt.inserted, 2);
  await api(
    d + "/imports/validate",
    {
      ...batch,
      mode: "append",
      batchId: randomUUID(),
    },
    409,
  );
  assert.deepEqual(await send(batch), receipt);
  await send({ ...batch, mode: "append" }, 409);
  await send({ ...batch, mode: "append", batchId: randomUUID() }, 409);
  const bad = await send(
    {
      ...batch,
      batchId: randomUUID(),
      rows: [
        { ...rows[0], count: 0 },
        { ...rows[1], count: "bad" },
      ],
    },
    422,
  );
  assert.deepEqual(bad.errors, [{ row: 2, field: "count" }]);
  const third = {
    observedAt: "2028-02-29T19:00:00Z",
    store: "south",
    count: 5,
  };
  const row = await api(d + "/rows?schemaVersion=1", third, 201);
  await api(
    d + "/rows/" + row.id + "?schemaVersion=1",
    { ...third, store: "north" },
    422,
    "PATCH",
    1,
  );
  await api(d + "/rows/" + row.id + "?schemaVersion=1", third, 200, "PATCH", 1);
  await api(d + "/rows/" + row.id, undefined, 412, "DELETE", 1);
  await api(d + "/rows/" + row.id, undefined, 200, "DELETE", 2);
  await send({ ...batch, batchId: randomUUID(), rows: [third] });
  await restart();
  const sum = async () =>
    (await api(d + "/rows")).reduce(
      (n, r) => n + Number(r.values.count.text),
      0,
    );
  assert.equal(await sum(), 25);
  const metric = {
    key: "volume",
    name: "Volume",
    owner: "editor",
    description: "Synthetic orders",
    datasetId: dataset.id,
    valueField: "count",
    aggregation: "sum",
    unit: "orders",
    precision: 0,
    dimensions: ["store"],
  };
  const goal={direction:"atLeast",target:"25.00"};
  await api(p + "/metrics", {...metric,goal:{direction:"invalid",target:"0"}},422);
  await api(p + "/metrics", {...metric,goal}, 201);
  const query = p + "/metrics/volume/values?from=2028-02-29&to=2028-03-01";
  assert.equal((await api(query)).points[0].value, 25);
  assert.equal(
    (await api(query + "&interval=day&filter.store=north")).points[0].value,
    20,
  );
  assert.deepEqual(
    (await api(query + "&groupBy=store")).points.map((p) => p.value),
    [20, 5],
  );
  await api(
    p + "/metrics",
    { ...metric, key: "closing", aggregation: "last" },
    201,
  );
  assert.deepEqual(
    (
      await api(query.replace("volume", "closing") + "&groupBy=store")
    ).points.map((p) => p.value),
    [8, 5],
  );
  await api(
    p + "/metrics",
    { ...metric, key: "p75", aggregation: "prepared" },
    201,
  );
  for (const [aggregation, expected] of [
    ["avg", 25 / 3],
    ["countRows", 3],
    ["min", 5],
    ["max", 12],
  ]) {
    const key = "test_" + aggregation.toLowerCase();
    await api(p + "/metrics", { ...metric, key, aggregation }, 201);
    const original = query.replace("volume", key);
    const actual = (await api(original)).points[0].value;
    assert.ok(Math.abs(actual - expected) < 1e-12);
  }
  for(const [interval,first] of [["day","2028-02-29"],["week","2028-02-28"],["month","2028-02-01"]]){
    const result=await api(query+"&interval="+interval);
    assert.deepEqual(result.points.map(p=>[p.date,p.value]),[[first,25]]);
    assert.equal((await api(query.replace("volume","test_countrows")+"&interval="+interval)).points[0].value,3);
  }
  checkDays(sql);
  await api(query.replace("volume", "p75"), undefined, 422);
  assert.deepEqual(
    (await api(query.replace("02-29", "02-27").replace("03-01", "02-28")))
      .points,
    [],
  );
  assert.equal(
    (
      await send({
        ...batch,
        batchId: randomUUID(),
        rows: [{ ...rows[1], count: 10 }],
      })
    ).updated,
    1,
  );
  assert.equal(await sum(), 27);
  assert.equal((await api(query)).points[0].value, 27);
  const m = await api(p + "/metrics/volume");
  assert.deepEqual(await api(p+"/metrics?dataset="+randomUUID()),[]);
  assert.ok((await api(p+"/metrics?dataset="+m.schema.id)).some(item=>item.id===m.id));
  const b = await api(p + "/dashboards", { name: "Performance" }, 201);
  const path = p + "/dashboards/" + b.id;
  const widget = {
    id: randomUUID(),
    title: "Orders",
    type: "kpi",
    metricId: m.id,
    metricVersion: 1,
    showGoal: true,
    comparePrevious: true,
    layout: { x: 0, y: 0, width: 6, height: 3 },
    interval: "total",
    filterField: m.schema.fields[0].id,
  };
  const design = {
    name: "Performance",
    pages: [
      {
        name: "Overview",
        id: randomUUID(),
        sections: [{ id: randomUUID(), name: "Totals", widgets: [widget] }],
      },
    ],
  };
  const preview =
    path + "/widgets/" + widget.id + "/preview?from=2028-02-29&to=2028-03-01";
  assert.equal(
    (await api(preview, design, 200, "POST", 1)).points[0].value,
    27,
  );
  const adjacent=await api(preview.replace("2028-03-01","2028-03-02").replace("2028-02-29","2028-03-01")+
    "&filter.store=north",design,200,"POST",1);
  assert.equal(adjacent.previous.exactValue,"22");
  assert.equal(adjacent.previous.change??null,null);
  await api(preview, design, 412, "POST", 2);
  const previewPage=path+"/pages/"+design.pages[0].id+"/preview?from=2028-02-29&to=2028-03-01";
  const second={...widget,id:randomUUID(),layout:{...widget.layout,x:6}};
  const pair=structuredClone(design);
  pair.pages[0].sections[0].widgets.push(second);
  const readings=await api(previewPage,pair,200,"POST",1);
  assert.deepEqual(readings[widget.id],readings[second.id]);
  assert.equal(readings[widget.id].points[0].value,27);
  assert.equal(readings[widget.id].link??null,null);
  assert.deepEqual(Object.keys(await api(previewPage+"&start=1&count=1",pair,200,"POST",1)),[second.id]);
  const sibling=structuredClone(pair);
  sibling.pages[0].sections[0].widgets[1].filterField=null;
  const slice=await api(previewPage+"&start=1&count=1&filter.store=north",sibling,200,"POST",1);
  assert.equal(slice[second.id].points[0].value,27);
  await api(previewPage,pair,412,"POST",2);
  await api(previewPage,pair,428,"POST");
  assert.equal((await api(path + "/draft")).revision, 1);
  await api(path + "/publish", {}, 422, "POST", 1);
  await api(path + "/draft", design, 200, "PUT", 1);
  await api(path + "/publish", {}, 200, "POST", 2);
  await api(path + "/draft", design, 412, "PUT", 2);
  await api(
    p + "/metrics/volume",
    { ...metric, aggregation: "max" },
    200,
    "PATCH",
    1,
  );
  await api(path + "/draft", { ...design, name: "Pending" }, 200, "PUT", 3);
  const destinations=(await api(p+"/settings")).links;
  assert.equal(destinations.find(link=>link.path===b.id).title,design.name);
  assert.ok(destinations.every(link=>!link.title.includes("Pending")));
  await restart();
  assert.equal((await api(path)).design.name, "Performance");
  assert.deepEqual(await api(p+"/dashboards?cursor=1&limit=1"),[]);
  assert.equal((await api(p+"/dashboards?cursor=0&limit=1"))[0].id,b.id);
  const widgetPath =
    path + "/widgets/" + widget.id + "/data?from=2028-02-29&to=2028-03-01";
  const pagePath=path+"/pages/"+design.pages[0].id+"/series?from=2028-02-29&to=2028-03-01";
  await api(pagePath+"&publication=1",undefined,412);
  for(const count of [0,17])await api(pagePath+"&publication=3&count="+count,undefined,400);
  assert.deepEqual(await api(pagePath+"&publication=3&start=1&count=1"),{});
  assert.deepEqual((await api(pagePath+"&publication=3"))[widget.id],await api(widgetPath));
  assert.equal((await api(pagePath+"&publication=3&filter.store=north"))[widget.id].points[0].value,22);
  for(const scope of [widgetPath,pagePath+"&publication=3",preview]){
    const get=(options,status)=>scope===preview?api(scope+options,design,status,"POST",4):
      api(scope+options,undefined,status);
    for(const options of ["&filters.store=north","&interval=day","&from=2028-02-29"])
      await get(options,400);
    for(const options of ["&filter.Store=north","&filter.unknown=x",
      "&filter.store=north&filter."+widget.filterField+"=south"])
      await get(options,422);
    const all=await get("&filter.store=north&filter.store=south",200);
    assert.equal((all[widget.id]??all).points[0].value,27);
  }
  await api(widgetPath + "&publication=1", undefined, 412);
  assert.equal((await api(widgetPath)).points[0].value, 27);
  const previous=(await api(widgetPath)).previous;
  assert.equal(previous.from,"2028-02-28");
  assert.equal(previous.to,"2028-02-29");
  assert.equal(previous.exactValue??null,null);
  assert.deepEqual((await api(widgetPath)).goal,goal);
  assert.equal((await api(widgetPath)).goalMet,true);
  assert.equal((await api(widgetPath+"&filter.store=north")).goalMet,false);
  assert.equal((await api(widgetPath+"&filter.store=absent")).goalMet??null,null);
  assert.equal((await api(query)).goal??null,null);
  assert.equal(
    (await api(widgetPath + "&filter.store=north")).points[0].value,
    22,
  );
  assert.equal((await api(query)).points[0].value, 12);
  await checkTools({
    origin,
    token,
    api,
    project,
    dataset,
    board: b,
    widget,
    rows,
  });
  await importChecks({ api, sql, origin, bearer, p, metric });
  await correctionChecks({api, origin, project, token, sql});
  await rateChecks(api,p);
  checkDays(sql);
  assert.equal(sql("begin; delete from observations; select count(*) from observation_days; rollback;"),"0");
  checkDays(sql);
  console.log("Replay, rollback, correction, CRUD and restart passed");
});
