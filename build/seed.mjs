import { randomUUID as uid } from "node:crypto";
import { pathToFileURL } from "node:url";
export async function seed(origin, issuer) {
  const token = async (subject) => {
    const response = await fetch(issuer + "/fixture?sub=" + subject, {
      method: "POST",
    });
    return (await response.json()).access_token;
  };
  const bearer = await token("owner");
  async function api(
    path,
    body,
    revision,
    method = body ? "POST" : "GET",
    credential = bearer,
  ) {
    const response = await fetch(origin + "/api/v1" + path, {
      method,
      headers: {
        Authorization: "Bearer " + credential,
        "Content-Type": "application/json",
        ...(revision ? { "If-Match": '"' + revision + '"' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok)
      throw Error(method + " " + path + " " + (await response.text()));
    return response.json();
  }
  const owner = (await api("/me")).account;
  const reader = (await api("/me", null, null, "GET", await token("reader")))
    .account;
  const editor = (await api("/me", null, null, "GET", await token("editor")))
    .account;
  const existing = await api("/projects");
  for (const engineering of [true, false]) {
    const slug = engineering ? "engineering" : "online-store";
    if (existing.some((p) => p.slug === slug)) {
      console.log("Already exists", slug);
      continue;
    }
    const name = engineering ? "Engineering" : "Online Store";
    const project = await api("/projects", { admin: owner.id, name, slug });
    const p = "/projects/" + project.id;
    await api(p + "/members/" + reader.id, { role: "viewer" }, 1, "PUT");
    await api(
      p + "/members/" + editor.id,
      { role: engineering ? "admin" : "viewer" },
      2,
      "PUT",
    );
    const label = engineering ? "Releases" : "Orders";
    const group = engineering ? "team" : "store";
    const extra = engineering ? "service" : "region";
    const second = engineering ? "p75" : "revenue";
    const unit = engineering ? "releases" : "orders";
    const fields = [group, extra, "count", second].map((key, i) => ({
      name: key[0].toUpperCase() + key.slice(1),
      key,
      type: i < 2 ? "text" : "number",
      required: true,
      keyPart: i < 2,
      prepared: engineering && i === 3,
    }));
    const ds = await api(p + "/datasets", {
      name: label,
      key: unit,
      grain: "instant",
      timeZone: "UTC",
      fields,
    });
    const rows = [];
    const days = Array.from({ length: 14 }, (_, i) =>
      new Date(Date.UTC(2028, 1, 16 + i)).toISOString().slice(0, 10),
    );
    for (const [i, day] of days.entries())
      for (let j = 0; j < 3; j++) {
        const count = engineering
          ? 1 + ((i * 3 + j * 2) % 7)
          : i === 13
            ? [12, 8, 5][j]
            : 3 + ((i * 7 + j * 3) % 11);
        rows.push({
          observedAt: day + "T" + ["08", "18", "19"][j] + ":00:00Z",
          [group]: (engineering
            ? ["Platform", "Platform", "Product"]
            : ["north", "north", "south"])[j],
          [extra]: (engineering
            ? ["Gateway", "Search", "Catalog"]
            : ["Coast", "Central", "Hills"])[j],
          count,
          [second]: engineering ? 4 + ((i + 2 * j) % 5) : count * (32 + 5 * j),
        });
      }
    await api(p + "/datasets/" + ds.id + "/imports", {
      batchId: uid(),
      mode: "upsert",
      schemaVersion: 1,
      rows,
    });
    async function metric(
      key,
      name,
      valueField,
      unit,
      aggregation,
      precision = 0,
    ) {
      return api(p + "/metrics", {
        key,
        name,
        description: "Synthetic daily observations",
        owner: "editor",
        datasetId: ds.id,
        valueField,
        unit,
        precision,
        aggregation,
        dimensions: [group, extra],
      });
    }
    const volume = await metric("volume", label, "count", unit, "sum");
    const other = engineering
      ? await metric("latency", "Lead time P75", second, "hours", "prepared", 1)
      : await metric("sales", "Revenue", second, "credits", "sum", 2);
    const average = await metric(
      "average",
      "Average volume",
      "count",
      unit,
      "avg",
      1,
    );
    const board = await api(p + "/dashboards", {
      name: engineering ? "Delivery overview" : "Sales overview",
    });
    const widget = (
      metric,
      title,
      type,
      x,
      y,
      width,
      height,
      interval = "total",
      groupBy = null,
      linked = true,
      color = "#11988b",
    ) => ({
      id: uid(),
      title,
      type,
      metricId: metric.id,
      metricVersion: metric.version,
      interval,
      groupBy,
      layout: { x, y, width, height },
      filterField: linked ? ds.fields[0].id : null,
      color,
    });
    const tab = (name, heading, widgets) => ({
      id: uid(),
      name,
      sections: [{ id: uid(), name: heading, widgets }],
    });
    const overview = tab("Overview", "Performance", [
      widget(volume, label + " delivered", "kpi", 0, 0, 4, 3),
      widget(average, "Average per observation", "kpi", 4, 0, 4, 3),
      widget(
        engineering ? volume : other,
        engineering ? "All teams" : "Revenue",
        "kpi",
        8,
        0,
        4,
        3,
        "total",
        null,
        !engineering,
      ),
      widget(volume, "Daily " + unit, "line", 0, 3, 7, 6, "day", group),
      widget(
        volume,
        label + " by " + group,
        "bar",
        7,
        3,
        5,
        6,
        "total",
        group,
        false,
        "#5b79ce",
      ),
    ]);
    const details = tab(
      engineering ? "Services" : "Regions",
      engineering ? "Service performance" : "Regional sales",
      [
        widget(
          other,
          engineering ? "Lead time by service" : "Revenue by region",
          engineering ? "line" : "bar",
          0,
          0,
          7,
          6,
          engineering ? "day" : "total",
          extra,
        ),
        widget(
          volume,
          label + " by " + extra,
          "table",
          7,
          0,
          5,
          6,
          "total",
          extra,
        ),
      ],
    );
    const path = p + "/dashboards/" + board.id;
    await api(
      path + "/draft",
      {
        name: board.design.name,
        pages: [overview, details],
        start: overview.id,
        from: "2028-02-16",
        to: "2028-03-01",
      },
      1,
      "PUT",
    );
    await api(path + "/publish", {}, 2);
    console.log(name, origin + "/#" + project.id + "/overview/" + board.id);
  }
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const origin = process.env.Identity__Origin ?? "http://localhost:5080";
  const issuer = process.env.Identity__Issuer ?? "http://localhost:5090";
  if (
    ![origin, issuer].every((v) =>
      ["localhost", "127.0.0.1"].includes(new URL(v).hostname),
    )
  )
    throw Error("Local environments only");
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(origin + "/health/ready")).ok) break;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  await seed(origin, issuer);
}
