import { oversizedRequest } from "./limits.mjs";
import { contracts } from "./contracts.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
export async function checkTools({
  origin,
  token,
  api,
  project,
  dataset,
  board,
  widget,
  rows,
}) {
  const p = "/projects/" + project.id;
  async function grant(subject, profile) {
    return api(
      p + "/integrations",
      {
        subject,
        profile,
        datasets: [dataset.id],
        expires: new Date(Date.now() + 3600000).toISOString(),
      },
      201,
    );
  }
  const writer = await grant("loader", "writer");
  const analyst = await grant("analyst", "viewer");
  const clients = [];
  async function connect(resource, sub) {
    const client = new Client({ name: "synthetic-check", version: "0.1.0" });
    const transport = new StreamableHTTPClientTransport(
      new URL("/mcp/" + resource, origin),
      {
        requestInit: {
          headers: {
            Authorization: "Bearer " + (await token(sub, "mcp/" + resource)),
          },
        },
      },
    );
    await client.connect(transport);
    clients.push(client);
    return client;
  }
  try {
    const admin = await connect("admin", "loader"),
      reader = await connect("client", "analyst"),
      author = await connect("author", "draft-helper");
    const adminTools = (await admin.listTools()).tools,
      clientTools = (await reader.listTools()).tools;
    const authorTools = (await author.listTools()).tools;
    await contracts(origin, token, adminTools, clientTools, authorTools);
    assert.equal(authorTools.length, 3);
    assert.equal(adminTools.length, 4);
    assert.equal(clientTools.length, 6);
    assert.ok(
      clientTools.every(
        (t) =>
          t.inputSchema.required.includes("projectId") &&
          t.name !== "upsert_rows",
      ),
    );
    assert.ok(
      adminTools.every((t) => t.inputSchema.required.includes("datasetId")),
    );
    const fields = {
      get_dashboard_context:["id","revision","sections"],
      list_dashboards:["items"], list_metrics:["items"],
      describe_metric:["id","key","unit","schema","version"],
      get_dataset_schema:["id","fields","version"],
      validate_batch:["status","batchId"], upsert_rows:["status","batchId","updated"],
      get_import_status:["status","batchId"], query_metric:["points","filters","version","unit","interval"],
      get_widget_data:["points","filters","version","unit","interval"],
    };
    const call = async (client, name, args) => {
      const result = await client.callTool({ name, arguments: { projectId: project.id, ...args } });
      const value = result.structuredContent;
      if (!result.isError) {
        for(const key of fields[name]) assert.ok(Object.hasOwn(value,key),name+" lacks "+key);
        if (value.points) for(const point of value.points)
          assert.ok(point.value == null || typeof point.exactValue==="string");
        if (value.id) assert.equal(typeof value.id,"string");
      } else if(value) assert.equal(typeof value.code,"string");
      return result;
    };
    const base = { datasetId: dataset.id };
    const batch = { ...base, rows, batchId: randomUUID(), schemaVersion: 1 };
    for(const fraction of ["",".",".1",".123456",".1234567"]){
      const observedAt="2028-02-29T04:00:00"+fraction+"Z";
      const input={...batch,batchId:randomUUID(),rows:[{...rows[0],observedAt}]};
      const invalid=fraction==="."||fraction===".1234567";
      const checked=await call(admin,"validate_batch",input);
      assert.equal(!!checked.isError,invalid);
      const {datasetId,...data}=input;
      const result=await api(p+"/datasets/"+datasetId+"/imports/validate",data,invalid?422:200);
      if(invalid)assert.equal(result.code,"invalid_field_type");
      else assert.equal(result.status,"valid");
    }
    const q = {
      metricKey: "volume",
      from: "2028-02-29",
      to: "2028-03-01",
      filters: { store: "north" },
    };
    const read = async (q) =>
      (await call(reader, "query_metric", q)).structuredContent;
    assert.equal((await read({ ...q, filters: {} })).points[0].value, 27);
    assert.equal(
      (await call(admin, "get_dataset_schema", base)).structuredContent.id,
      dataset.id,
    );
    assert.equal(
      (await call(admin, "get_dataset_schema", { datasetId: randomUUID() }))
        .isError,
      true,
    );
    assert.equal(
      (
        await call(admin, "get_dataset_schema", {
          ...base,
          projectId: randomUUID(),
        })
      ).isError,
      true,
    );
    assert.equal(
      (await call(admin, "validate_batch", batch)).structuredContent.status,
      "valid",
    );
    const receipt = (await call(admin, "upsert_rows", batch)).structuredContent;
    assert.equal(receipt.updated, 1);
    assert.equal(receipt.unchanged, 1);
    const replay = (await call(admin, "validate_batch", batch)).structuredContent;
    assert.deepEqual(replay, {...receipt,status:"valid",validationBasis:"receipt",currentSchemaVersion:1});
    const forecast=(await call(admin,"validate_batch",{...batch,batchId:randomUUID()})).structuredContent;
    assert.equal(forecast.validationBasis,"forecast");
    assert.equal(forecast.currentSchemaVersion,1);
    assert.equal(forecast.unchanged,rows.length);
    assert.equal(
      (
        await call(admin, "get_import_status", {
          ...base,
          batchId: batch.batchId,
        })
      ).structuredContent.status,
      "accepted",
    );
    const alternate = await grant("backup-loader", "writer");
    const backup = await connect("admin", "backup-loader");
    assert.equal(
      (
        await call(backup, "get_import_status", {
          ...base,
          batchId: batch.batchId,
        })
      ).structuredContent.code,
      "not_found",
    );
    assert.equal(
      (await api(p + "/integrations/" + alternate.id)).author,
      alternate.author,
    );
    assert.ok(alternate.author);
    const catalog = (
      await call(reader, "list_metrics", { cursor: 0, limit: 1 })
    ).structuredContent.items;
    const detail = (
      await call(reader, "describe_metric", { metricKey: "volume", version: 1 })
    ).structuredContent;
    assert.deepEqual(catalog, [detail]);
    assert.deepEqual(detail.goal,{direction:"atLeast",target:"25.00"});
    assert.equal((await call(reader,"query_metric",q)).structuredContent.goalMet,false);
    assert.deepEqual(
      detail.schema.fields.map((f) => f.key),
      ["store"],
    );
    assert.equal(detail.schema.id, undefined);
    assert.equal(
      (
        await call(reader, "describe_metric", {
          metricKey: "volume",
          version: 2,
        })
      ).structuredContent.code,
      "not_found",
    );
    for (const args of [
      { metricKey: 1 },
      { metricKey: "volume", version: "1" },
      { metricKey: "volume", extra: true },
      {},
    ])
      assert.equal(
        (await call(reader, "describe_metric", args)).structuredContent.code,
        "invalid_request",
      );
    const second = await api(
      p + "/datasets",
      {
        key: "shipments",
        name: "Shipments",
        timeZone: "UTC",
        grain: "instant",
        fields: [
          {
            key: "count",
            name: "Count",
            type: "number",
            required: true,
            keyPart: false,
          },
        ],
      },
      201,
    );
    const count = await api(
      p + "/metrics",
      {
        key: "shipments",
        name: "Shipments",
        description: "",
        owner: "owner",
        unit: "boxes",
        datasetId: second.id,
        aggregation: "sum",
        valueField: "count",
        precision: 0,
        dimensions: [],
      },
      201,
    );
    const mixed = await api(p + "/dashboards", { name: "Mixed" }, 201);
    const mixedPath = p + "/dashboards/" + mixed.id;
    const widgets = [
      widget,
      {
        ...widget,
        id: randomUUID(),
        metricId: count.id,
        showGoal: false,
        filterField: null,
        layout: { ...widget.layout, x: 6 },
      },
    ];
    await api(
      mixedPath + "/draft",
      {
        name: "Mixed",
        pages: [
          {
            name: "Overview",
            id: randomUUID(),
            sections: [{ id: randomUUID(), name: "Values", widgets }],
          },
        ],
      },
      200,
      "PUT",
      1,
    );
    await api(mixedPath + "/publish", {}, 200, "POST", 2);
    assert.deepEqual(
      (await call(reader, "list_dashboards", {})).structuredContent.items.map(
        (b) => b.id,
      ),
      [board.id],
    );
    assert.equal(
      (
        await call(reader, "get_widget_data", {
          dashboardId: mixed.id,
          widgetId: widget.id,
          from: q.from,
          to: q.to,
        })
      ).isError,
      true,
    );
    const headers = { authorization: "Bearer " + (await token("analyst")) };
    const visible = await (
      await fetch(origin + "/api/v1" + p + "/metrics/volume", { headers })
    ).json();
    assert.deepEqual(visible, detail);
    const direct = origin + "/api/v1" + mixedPath;
    assert.equal((await fetch(direct, { headers })).status, 404);
    assert.equal(
      (
        await fetch(
          direct +
            "/widgets/" +
            widget.id +
            "/data?from=" +
            q.from +
            "&to=" +
            q.to,
          { headers },
        )
      ).status,
      404,
    );
    const data = await read(q);
    assert.ok(data.link.endsWith("/" + board.id));
    assert.equal(data.unit, "orders");
    assert.equal(data.version, 1);
    assert.equal(data.points[0].value, 20);
    assert.equal((await read({ ...q, filters: {} })).points[0].value, 25);
    assert.equal(
      (
        await call(reader, "get_widget_data", {
          dashboardId: board.id,
          widgetId: widget.id,
          from: q.from,
          to: q.to,
          filters: q.filters,
        })
      ).structuredContent.points[0].value,
      20,
    );
    for (const filters of [{ Store:"north" }, { store:"north", [widget.filterField]:"south" }]) {
      const bad=await call(reader,"get_widget_data",{
        dashboardId:board.id,widgetId:widget.id,from:q.from,to:q.to,filters,
      });
      assert.equal(bad.structuredContent.code,"invalid_dimension");
    }
    assert.equal((await call(reader, "upsert_rows", batch)).isError, true);
    const elevated = await connect("client", "owner");
    assert.equal((await call(elevated, "upsert_rows", batch)).isError, true);
    const wrong = await fetch(origin + "/mcp/admin", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + (await token("loader", "mcp/client")),
      },
    });
    assert.equal(wrong.status, 401);
    const envelope = JSON.stringify({
      jsonrpc: "2.0",
      id: 12,
      method: "tools/call",
      params: {
        name: "get_dataset_schema",
        arguments: { projectId: project.id, ...base },
      },
    });
    const headersForPost = {
      authorization: "Bearer " + (await token("loader", "mcp/admin")),
      accept: "application/json, text/event-stream",
      "content-type": "application/json",
    };
    const exactBody = envelope.padEnd(2097152, " ");
    const exact = await fetch(origin + "/mcp/admin", {
      method: "POST",
      headers: headersForPost,
      body: exactBody,
    });
    assert.equal(exact.status, 200);
    assert.ok((await exact.text()).includes(dataset.id));
    const oversized = await oversizedRequest(origin + "/mcp/admin", headersForPost, exactBody + " ");
    assert.equal(oversized.status, 413);
    await api(
      p + "/integrations",
      {
        subject: "expired",
        profile: "viewer",
        datasets: [dataset.id],
        expires: "2000-01-01T00:00:00Z",
      },
      403,
    );
    await grant("independent", "viewer");
    const independent = await connect("client", "independent");
    await api(p + "/workspace/revoke-selected/" + randomUUID(), {
      grants:[{id:writer.id,revision:writer.revision},{id:analyst.id,revision:analyst.revision+1}]
    }, 412, "POST");
    assert.equal((await call(reader,"query_metric",q)).structuredContent.points[0].value,20);
    assert.ok(!(await call(admin,"upsert_rows",batch)).isError);
    await api(p + "/workspace/revoke-selected/" + randomUUID(), {
      grants:[writer,analyst].map(g=>({id:g.id,revision:g.revision}))
    }, 200, "POST");
    assert.equal(
      (await call(admin, "upsert_rows", { ...batch, batchId: randomUUID() }))
        .isError,
      true,
    );
    assert.ok((await call(reader,"query_metric",q)).isError);
    assert.equal((await call(independent,"query_metric",q)).structuredContent.points[0].value,20);
    console.log(
      "SDK discovery, schemas, reads, upsert, isolation, audience and revocation passed",
    );
  } finally {
    await Promise.all(clients.map((client) => client.close()));
  }
}
