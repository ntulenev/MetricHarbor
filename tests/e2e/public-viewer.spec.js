import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { isolated } from "../../build/isolated.mjs";

test("anonymous viewing is opt-in, project-scoped, published only and revocable", async ({
  page,
  browser,
}) => {
  await isolated(async ({ origin, sql, token, restart }) => {
    sql(readFileSync("src/Persistence/Demo/setup.sql", "utf8"));
    const owner = { Authorization: "Bearer " + (await token("owner")) };
    const [privateProject, store] = await (
      await fetch(origin + "/api/v1/projects", { headers: owner })
    ).json();
    const api = origin + "/api/v1/projects/" + store.id;
    const directory = origin + "/public/v2/projects";
    let shared = directory + "/" + store.id;
    const dates = "?from=2028-02-29&to=2028-03-01";
    const [sales]=await (await fetch(api+"/dashboards",{headers:owner})).json();
    const approve=board=>({publications:[{dashboard:board.id,revision:board.revision}]});
    const change = (headers, revision, enabled = true, board = sales) =>
      fetch(api + "/public-approvals", {
        method: "PUT",
        headers: {
          ...headers,
          "Content-Type": "application/json",
          ...(revision ? { "If-Match": '"' + revision + '"' } : {}),
        },
        body: JSON.stringify(enabled?approve(board):{publications:[]}),
      });
    const check = async (url, status, options) => {
      const result = await fetch(url, options);
      expect(result.status, url).toBe(status);
      return result;
    };
    expect(store.anonymousViewer).toBe(false);
    await check(shared, 404);
    await check(shared + "/metrics/volume/values" + dates, 404);
    expect((await change({}, store.revision)).status).toBe(401);
    expect((await change(owner)).status).toBe(428);
    expect(
      (
        await change(
          { Authorization: "Bearer " + (await token("reader")) },
          store.revision,
        )
      ).status,
    ).toBe(403);
    const draft = await (
      await check(api + "/dashboards", 201, {
        method: "POST",
        headers: { ...owner, "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Unpublished draft" }),
      })
    ).json();
    const preview="/dashboards/"+draft.id+"/pages/"+store.id+"/preview"+dates;
    await check(api+preview,403,{
      method:"POST",
      headers:{Authorization:"Bearer "+await token("reader"),"Content-Type":"application/json","If-Match":'"1"'},
      body:JSON.stringify(draft.design)
    });

    const link = (name, p = page) => p.getByRole("link", { name, exact: true });
    const button = (name, p = page) =>
      p.getByRole("button", { name, exact: true });
    await page.goto(origin);
    await link("Sign in").click();
    await link("owner").click();
    await link("Online Store").click();
    await link("Members").click();
    await expect(link("Open viewer")).toHaveCount(0);
    await page.getByRole("checkbox",{name:/Sales overview/}).check();
    await button("Review visitor access").click();
    const reading=page.locator(".visitor-reading").first();
    await expect(reading).toContainText("volume v1");
    await expect(reading).toContainText("Store (store");
    await expect(reading).toContainText("UTC");
    const sample=reading.locator(".export-review");
    await sample.locator("summary").click();
    await button("Show sample",sample).click();
    await expect(sample.locator("output")).toContainText('"Exact value"');
    const before=(await sample.locator("output").textContent()).split(/\r?\n/);
    expect(before[1]).toContain('"335"');
    const choices=page.locator(".choice-review").first();
    await choices.locator("summary").click();
    await choices.getByRole("button",{name:"Show choices"}).click();
    await expect(choices.locator("output")).toContainText("north");
    await expect(choices.locator("output")).toContainText("south");
    await expect(link("Open viewer")).toHaveCount(0);
    await button("Approve visitor access").click();
    const address = await page.getByLabel("Public viewer link").inputValue();
    await expect(link("Open viewer")).toHaveAttribute("href", address);
    expect((await change(owner, store.revision, false)).status).toBe(412);
    await check(shared, 404);
    const publicId = new URL(address).hash.slice(1).split("/")[0];
    shared = directory + "/" + publicId;
    const signedOut=await browser.newPage();
    try{
      await signedOut.goto(address);
      await link("Sales overview",signedOut).click();
      const exported=signedOut.waitForEvent("download");
      await signedOut.getByRole("button",{name:/^Actions for /}).first().click();
      await button("Download CSV",signedOut).click();
      const csv=readFileSync(await (await exported).path(),"utf8").replace(/^\uFEFF/,"");
      expect(csv.split(/\r?\n/).slice(0,2)).toEqual(before);
    }finally{await signedOut.close();}
    const accounts = sql("select count(*) from users");
    await restart();
    const info = await check(shared, 200);
    expect(info.headers.get("cache-control")).toBe("no-store");
    expect(await info.json()).toEqual({
      id: publicId,
      name: "Online Store",
      role: "viewer",
    });
    await check(shared.replace("/public/v2/","/public/v1/")+"/dashboards",410);
    await check(directory, 404);
    await check(directory + "/" + privateProject.id, 404);
    await check(directory + "/" + privateProject.id + "/dashboards", 404);
    await check(api + "/dashboards", 401);
    await check(origin + "/mcp/client", 401, { method: "POST" });
    await check(shared + "/dashboards", 405, { method: "POST" });
    const dashboards = await (await check(shared + "/dashboards", 200)).json();
    expect(dashboards).toHaveLength(1);
    expect(await (await check(shared+"/dashboards?limit=1&cursor=1",200)).json()).toEqual([]);
    const dashboard = "/dashboards/" + dashboards[0].id;
    const publish = {
      method: "POST",
      headers: { ...owner, "If-Match": '"1"' },
    };
    await check(api + dashboard + "/publish", 428, publish);
    await check(
      api + dashboard + "/publish?audienceRevision=" + store.revision,
      412,
      publish,
    );
    const currentDraft = await (
      await check(api + dashboard + "/draft", 200, { headers: owner })
    ).json();
    const acknowledged = await check(
      api + dashboard + "/publish?audienceRevision=" + (store.revision + 1),
      200,
      {
        method: "POST",
        headers: { ...owner, "If-Match": '"' + currentDraft.revision + '"' },
      },
    );
    const published = await acknowledged.json();
    expect(published.revision).toBe(currentDraft.revision + 1);
    await check(shared + dashboard,404);
    const reapproved=await (await change(owner,store.revision+1,true,published)).json();
    expect(reapproved.publicAddress).toBe(publicId);
    const widget = dashboards[0].design.pages[0].sections[0].widgets[0].id;
    const spec=await (await check(origin+"/openapi/v1.json",200)).json();
    const template="/public/v2/projects/{projectId}/dashboards/{id}/pages/{page}/series";
    const args={projectId:publicId,id:dashboards[0].id,page:dashboards[0].design.pages[0].id,
      publication:published.revision,from:"2028-02-29",to:"2028-03-01"};
    let resource=template;
    const search=new URLSearchParams();
    for(const parameter of spec.paths[template].get.parameters.filter(p=>p.required)){
      const value=args[parameter.name];
      expect(value).toBeTruthy();
      if(parameter.in==="path")resource=resource.replace("{"+parameter.name+"}",encodeURIComponent(value));
      else search.set(parameter.name,value);
    }
    const series=await (await check(origin+resource+"?"+search,200)).json();
    expect(series[widget].points[0].value).toBe(25);
    expect(series[widget].sourceToken).toMatch(/^[a-f0-9]{64}$/);
    expect(series[widget].generation).toMatch(/^[a-f0-9]{64}$/);
    const data = shared + dashboard + "/widgets/" + widget + "/data" + dates;
    await check(data + "&publication=" + dashboards[0].revision, 412);
    expect((await (await check(data, 200)).json()).points[0].value).toBe(25);
    for (const path of [
      "/users",
      "/members",
      "/audit",
      "/integrations",
      "/datasets",
      "/dashboards?draft=true",
      "/dashboards/" + draft.id,
      dashboard + "/draft",
    ]) {
      await check(shared + path, 404);
    }
    await check(shared + "/metrics", 404);
    const metrics = await (await check(shared + "/metrics?dashboard="+sales.id, 200)).json();
    expect(metrics.length).toBeGreaterThan(0);
    for (const metric of metrics) {
      expect(metric).not.toHaveProperty("owner");
      expect(metric.schema).not.toHaveProperty("id");
      expect(
        metric.schema.fields.every((field) =>
          metric.dimensions.includes(field.key),
        ),
      ).toBe(true);
    }

    const visitor = await browser.newPage();
    try {
      await visitor.goto(address);
      await link("Sales overview", visitor).click();
      await expect(visitor.locator(".nerpa-launch, #nerpa-guide")).toHaveCount(0);
      await expect(visitor.locator(".kpi").first()).toContainText("335");
      await expect(visitor.locator(".plot svg")).toHaveCount(2);
      await expect(
        visitor.getByRole("link", {
          name: /Members|Projects|Datasets|Integrations|Audit/,
        }),
      ).toHaveCount(0);
      await expect(button("Edit dashboard", visitor)).toHaveCount(0);
      await visitor.getByLabel("Store", { exact: true }).fill("north");
      await visitor.getByLabel("From", { exact: true }).fill("2028-02-29");
      await button("Apply filters", visitor).click();
      await expect(visitor.locator(".kpi").first()).toContainText("20");
      await expect(link("Metrics", visitor)).toHaveCount(0);
      await check(shared + "/metrics/volume/values" + dates,404);
      expect(sql("select count(*) from users")).toBe(accounts);

      // Browser sessions are in memory. Sign back in after the host restart.
      await page.goto(origin + "/login");
      await link("owner").click();
      await link("Online Store").click();
      await link("Members").click();
      await button("Disable anonymous viewing").click();
      await expect(page.locator(".sharing strong").first()).toHaveText("Private · Sign-in required");
      await expect(button("Disable anonymous viewing")).toHaveCount(0);
      await expect(button("Review visitor access")).toBeVisible();
      for (const url of [
        shared,
        data,
        shared + "/metrics/volume/values" + dates,
      ])
        await check(url, 404);
      await visitor.reload();
      await expect(
        visitor.getByRole("heading", { name: "Project unavailable" }),
      ).toBeVisible();
      await expect(visitor.locator("output")).toHaveCount(0);
      // A project administrator with no portal privileges can also manage their project.
      const engineering = origin + "/api/v1/projects/" + privateProject.id;
      const [engineeringBoard]=await (await check(engineering+"/dashboards",200,{headers:owner})).json();
      const enabled = await (
        await check(engineering + "/public-approvals", 200, {
          method: "PUT",
          headers: {
            Authorization: "Bearer " + (await token("editor")),
            "Content-Type": "application/json",
            "If-Match": '"' + privateProject.revision + '"',
          },
          body: JSON.stringify(approve(engineeringBoard)),
        })
      ).json();
      await check(directory + "/" + enabled.publicAddress, 200);
      let revision = enabled.revision;
      for (const action of ["archive", "restore"]) {
        const updated = await (
          await check(engineering + "/" + action, 200, {
            method: "POST",
            headers: { ...owner, "If-Match": '"' + revision + '"' },
          })
        ).json();
        revision = updated.revision;
        expect(updated.anonymousViewer).toBe(false);
        await check(directory + "/" + enabled.publicAddress, 404);
      }
      const fresh = await (await change(owner, reapproved.revision + 1, true, published)).json();
      expect(fresh.publicAddress).not.toBe(publicId);
      await check(shared, 404);
      await check(directory + "/" + fresh.publicAddress, 200);
      const audit = await (
        await check(api + "/audit", 200, { headers: owner })
      ).json();
      expect(audit.map((e) => e.action)).toEqual(
        expect.arrayContaining(["viewer.approve", "viewer.disable"]),
      );
    } finally {
      await visitor.close();
    }
  });
});
