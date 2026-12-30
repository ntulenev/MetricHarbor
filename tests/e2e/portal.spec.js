import { invoke } from "../invoke.mjs";
import { versionTag } from "../version.mjs";
import { test, expect } from "@playwright/test";
import { isolated } from "../../build/isolated.mjs";

test("create, edit, publish, check stale revision and preserve viewer snapshot", async ({
  browser,
}) => {
  await isolated(async ({ origin, restart, token }) => {
    const editorContext = await browser.newContext({
      viewport: { width: 1440, height: 960 },
    });
    const page = await editorContext.newPage();
    const viewer = await browser.newPage();
    const grids = {editor:[],viewer:[]};
    for(const [client,requests] of [[page,grids.editor],[viewer,grids.viewer]]){
      client.on("request",r=>{
        if(new URL(r.url()).pathname==="/designer-grid.js")requests.push(r.url());
      });
    }
    const button = (name, p = page) =>
      p.getByRole("button", { name, exact: true });
    const label = (name, p = page) => p.getByLabel(name, { exact: true });
    const login = async (p, user) => {
      p.on("pageerror", (err) => console.error("Browser error", err.message));
      await p.goto(origin);
      await p.getByRole("link", { name: "Sign in" }).click();
      await p.getByRole("link", { name: user, exact: true }).click();
      await expect(p.locator("footer")).toContainText(versionTag);
    };
    await login(viewer, "reader");
    await login(page, "owner");
    await page.getByText("New project").click();
    async function projectId(slug) {
      expect(new URL(page.url()).pathname).toBe("/"+slug+"/members");
      const response=await page.request.get(origin+"/api/v1/projects?slug="+slug);
      const projects=await response.json();
      expect(projects).toHaveLength(1);
      return projects[0].id;
    }
    async function create(name, slug) {
      await label("Project name").fill(name);
      await label("Address").fill(slug);
      await button("Create project").click();
      await expect(button("Assign role")).toBeVisible();
      return projectId(slug);
    }
    await label("Project name").fill("Engineering");
    await label("Address").fill("engineering");
    await label("First administrator").selectOption({ index: 1 });
    await button("Create project").click();
    await expect(page.getByRole("row", { name: "reader admin" })).toBeVisible();
    const engineering = await projectId("engineering");
    await page.getByText("Portal admin", { exact: true }).first().click();
    const pid = await create("Online Store", "store");
    await label("Account").selectOption({ index: 1 });
    await button("Assign role").click();
    await expect(page.getByRole("cell", { name: "reader" })).toBeVisible();
    await page.getByText("Datasets", { exact: true }).first().click();
    await button("New dataset").click();
    await label("Dataset name").fill("Orders");
    await label("Code").fill("orders");
    await label("Label").fill("Store");
    await label("Field code").fill("store");
    await label("Usage").selectOption("Row key");
    await button("Add field").click();
    await label("Label").last().fill("Count");
    await label("Field code").last().fill("count");
    await label("Type").last().selectOption("number");
    await button("Create dataset").click();
    await expect(button("Add row")).toBeVisible();
    const storeDataset = new URL(page.url()).pathname.split("/")[3];
    for (const [hour, n, store] of [
      ["08", "12", "north"],
      ["18", "8", "north"],
      ["19", "5", "south"],
    ]) {
      await label("Observed at (UTC)").fill("2028-02-29T" + hour + ":00");
      await label("Store").fill(store);
      await label("Count").fill(n);
      await button("Add row").click();
      await expect(
        page.getByRole("cell", { name: n, exact: true }),
      ).toBeVisible();
    }
    await page.getByText("Metrics", { exact: true }).first().click();
    await button("New metric").click();
    await label("Metric name").fill("Order volume");
    await label("Stable code").fill("volume");
    await label("Unit").fill("orders");
    await label("Target direction").selectOption("atLeast");
    await label("Target value").fill("25");
    await page.getByText("Test before saving").click();
    await label("Preview from").fill("2028-02-29");
    await label("Preview until (exclusive)").fill("2028-03-01");
    await button("Test calculation").click();
    await expect(page.locator("output")).toContainText("25 orders");
    await expect(page.locator("output")).toContainText("Target ≥ 25 orders · Met");
    await button("Save metric").click();
    await expect(button("Revise")).toBeVisible();
    await button("New metric").click();
    await label("Metric name").fill("Largest order count");
    await label("Stable code").fill("volume_max");
    await label("Calculation").selectOption("max");
    await label("Unit").fill("orders");
    await button("Save metric").click();
    await expect(button("Revise")).toHaveCount(2);
    await page.getByText("Dashboards", { exact: true }).first().click();
    await label("Dashboard name").fill("Store activity");
    expect(grids.editor).toHaveLength(0);
    await button("Create dashboard").click();
    let tab = "Overview";
    page.on("dialog", (dialog) =>
      dialog.accept(dialog.type() === "prompt" ? tab : undefined),
    );
    await button("+ Add page").click();
    await button("+ Add widget").click();
    await expect(page.locator(".grid-stack-item .ui-resizable-handle").first()).toBeAttached();
    expect(grids.editor).toHaveLength(1);
    expect(grids.editor[0]).toMatch(/designer-grid\.js\?v=[a-f0-9]{64}$/);
    await label("From").fill("2028-02-29");
    await label("Until (exclusive)").fill("2028-03-01");
    await button("Apply filters").click();
    await button("Set default period").click();
    await button("Display").click();
    await page.getByRole("checkbox",{name:/Show target/}).check();
    await label("Compare with").selectOption("previous");
    await button("Apply changes").click();
    await button("Filters").click();
    await label("Linked filter").selectOption({ label: "Store" });
    await button("Apply changes").click();
    await expect(page.locator(".kpi")).toContainText("25");
    await button("Preview as viewer").click();
    await expect(page.locator(".kpi")).toContainText("25");
    await button("Back to designer").click();
    tab = "Regions";
    await button("+ Add page").click();
    await button("+ Add widget").click();
    await label("Widget type").selectOption("bar");
    await label("Group by").selectOption("store");
    await button("Apply changes").click();
    await expect(page.locator(".plot svg")).toBeVisible();
    // Check an unpublished draft against an independent reader after publication.
    const snapshot=async target=>{
      await expect(target.locator(".published-grid .plot svg")).toBeVisible();
      await target.locator(".widget-body summary").click();
      await expect(target.locator(".widget-body tbody tr")).toHaveCount(2);
      return {
        title:await target.locator(".widget-title").allInnerTexts(),
        values:await target.locator(".widget-body tbody tr").allInnerTexts(),
        ticks:await target.locator(".plot svg text").allTextContents(),
        scope:await target.locator(".widget-scope").allInnerTexts()
      };
    };
    await button("Preview as viewer").click();
    const draftView=await snapshot(page);
    await button("Back to designer").click();
    await button("Save draft").click();
    await expect(page.locator(".status")).toContainText("r2");
    await viewer.goto(origin + "/#" + pid + "/overview");
    await viewer.reload();
    await expect(viewer.getByText("No dashboards yet.")).toBeVisible();
    const stale = await page.context().newPage();
    const storeBoard = new URL(page.url()).pathname.split("/")[3];
    await stale.goto(page.url());
    await expect(button("Save draft", stale)).toBeVisible();
    await button("Publish").click();
    await expect(page.locator(".kpi")).toContainText("25");
    await button("Save draft", stale).click();
    await expect(stale.getByRole("alert")).toContainText("Someone else");
    await stale.close();
    const url = page.url();
    await viewer.goto(url);
    await viewer.reload();
    await expect(viewer.locator(".kpi")).toContainText("25");
    await expect(viewer.locator(".goal-line")).toContainText("Met");
    await expect(viewer.locator(".period-change")).toContainText("No previous reading");
    await viewer.locator(".metric-info").first().click();
    await expect(viewer.locator(".comparison-details")).toContainText("2028-02-28 to 2028-02-29");
    await viewer.locator("dialog.explain[open]").getByRole("button",{name:"Close"}).click();
    await button("Regions",viewer).click();
    expect(await snapshot(viewer)).toEqual(draftView);
    await button("Overview",viewer).click();
    await label("Store", viewer).fill("north");
    await button("Apply filters", viewer).click();
    await expect(viewer.locator(".kpi")).toContainText("20");
    expect(new URL(viewer.url()).pathname).toMatch(/^\/store\/[^/]+\/overview$/);
    const range = { from: "2028-02-29", to: "2028-03-01" };
    const write = async (count) =>
      invoke(origin, token, "owner", "admin", "upsert_rows", {
        projectId: pid,
        datasetId: storeDataset,
        batchId: crypto.randomUUID(),
        schemaVersion: 1,
        rows: [{ observedAt: "2028-02-29T18:00:00Z", store: "north", count }],
      });
    for (const [count, total] of [
      [10, 27],
      [8, 25],
    ]) {
      await write(count);
      await viewer.reload();
      await expect(label("Store", viewer)).toHaveValue("");
      await expect(viewer.locator(".kpi")).toContainText(String(total));
      const { items } = await invoke(
        origin,
        token,
        "reader",
        "client",
        "list_dashboards",
        { projectId: pid },
      );
      const widgetId = items[0].design.pages[0].sections[0].widgets[0].id;
      const snapshot = await invoke(
        origin,
        token,
        "reader",
        "client",
        "get_widget_data",
        {
          projectId: pid,
          dashboardId: storeBoard,
          widgetId,
          ...range,
          filters: { store: "north" },
        },
      );
      expect(snapshot.points[0].value).toBe(total - 5);
      expect(snapshot.unit).toBe("orders");
    }
    await button("Edit dashboard").click();
    await expect(button("Rename page")).toBeVisible();
    expect(grids.editor).toHaveLength(1);
    expect(grids.viewer).toHaveLength(0);
    tab = "Private changes";
    await button("Rename page").click();
    await button("Save draft").click();
    await expect(page.locator(".status")).toContainText("r4");
    await viewer.reload();
    await expect(button("Overview", viewer)).toBeVisible();
    for (const width of [360, 390, 768, 1440, 1920]) {
      await viewer.setViewportSize({ width, height: 900 });
      await expect(viewer.locator(".kpi")).toContainText("25");
      expect(
        await viewer.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    await viewer.keyboard.press("Tab");
    await button("Toggle theme", viewer).click();
    await expect(viewer.locator("html")).toHaveAttribute("data-theme", "dark");
    const field = (name) => label(name, viewer);
    const action = (name) => button(name, viewer);
    await viewer.goto(origin + "/#" + engineering + "/overview");
    await viewer.reload();
    await viewer.getByText("Datasets", { exact: true }).first().click();
    await action("New dataset").click();
    await field("Dataset name").fill("Releases");
    await field("Code").fill("releases");
    await field("Label").fill("Team");
    await field("Field code").fill("team");
    await field("Usage").selectOption("Row key");
    await action("Add field").click();
    await field("Label").last().fill("Count");
    await field("Field code").last().fill("count");
    await field("Type").last().selectOption("number");
    await action("Create dataset").click();
    await expect(action("Add row")).toBeVisible();
    const datasetId = new URL(viewer.url()).pathname.split("/")[3];
    await field("Observed at (UTC)").fill("2028-02-29T08:00");
    await field("Team").fill("east");
    await field("Count").fill("3");
    await action("Add row").click();
    await expect(viewer.getByRole("cell", { name: "east" })).toBeVisible();
    await invoke(origin, token, "reader", "admin", "upsert_rows", {
      projectId: engineering,
      datasetId,
      batchId: crypto.randomUUID(),
      schemaVersion: 1,
      rows: [{ observedAt: "2028-02-29T18:00:00Z", team: "west", count: 4 }],
    });
    await viewer.getByText("Metrics", { exact: true }).first().click();
    for (const [key, aggregation] of [
      ["volume", "sum"],
      ["volume_max", "max"],
    ]) {
      await action("New metric").click();
      await field("Metric name").fill("Releases " + aggregation);
      await field("Stable code").fill(key);
      await field("Calculation").selectOption(aggregation);
      await field("Unit").fill("releases");
      await action("Save metric").click();
      await expect(
        viewer.getByRole("cell", { name: key, exact: true }),
      ).toBeVisible();
    }
    await viewer.getByText("Dashboards", { exact: true }).first().click();
    await field("Dashboard name").fill("Delivery");
    await action("Create dashboard").click();
    let name = "Delivery totals";
    viewer.on("dialog", (dialog) =>
      dialog.accept(dialog.type() === "prompt" ? name : undefined),
    );
    await action("+ Add page").click();
    await action("Set start page").click();
    await field("From").fill(range.from);
    await field("Until (exclusive)").fill(range.to);
    await action("Apply filters").click();
    await action("Set default period").click();
    await action("+ Add widget").press("Enter");
    await expect(viewer.locator(".kpi")).toContainText("7");
    name = "Weekly";
    await action("+ Add page").click();
    await action("+ Add widget").click();
    await field("Widget type").selectOption("line");
    await field("Interval").selectOption("week");
    await action("Apply changes").click();
    await expect(viewer.locator(".plot svg")).toBeVisible();
    await field("Destination").selectOption({ index: 0 });
    await action("Copy widget").press("Enter");
    await field("Widget type").selectOption("table");
    await action("Apply changes").click();
    await field("Destination").selectOption({ index: 1 });
    await action("Move widget").press("Enter");
    await expect(viewer.locator(".widget-body table:visible")).toContainText(
      "7",
    );
    await action("Publish").click();
    await expect(viewer.locator(".kpi")).toContainText("7");
    const releaseUrl = viewer.url();
    const current = await invoke(
      origin,
      token,
      "reader",
      "client",
      "query_metric",
      {
        projectId: engineering,
        metricKey: "volume",
        ...range,
      },
    );
    expect(current.points[0].value).toBe(7);
    expect(current.unit).toBe("releases");
    await restart();
    await login(viewer, "reader");
    await viewer.goto(url);
    await expect(viewer.locator(".kpi")).toContainText("25");
    await viewer.goto(releaseUrl);
    await expect(viewer.locator(".kpi")).toContainText("7");
    await viewer.close();
    await editorContext.close();
  });
});
