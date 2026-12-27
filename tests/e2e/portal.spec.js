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
    async function create(name, slug) {
      await label("Project name").fill(name);
      await label("Address").fill(slug);
      await button("Create project").click();
      await expect(button("Assign role")).toBeVisible();
      return new URL(page.url()).hash.split("/")[0].slice(1);
    }
    await create("Engineering", "engineering");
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
    await button("Save metric").click();
    await expect(button("Revise")).toBeVisible();
    await page.getByText("Dashboards", { exact: true }).first().click();
    await label("Dashboard name").fill("Store activity");
    await button("Create dashboard").click();
    let tab = "Overview";
    page.on("dialog", (dialog) =>
      dialog.accept(dialog.type() === "prompt" ? tab : undefined),
    );
    await button("+ Add page").click();
    await button("+ Add widget").click();
    await label("From").fill("2028-02-29");
    await label("Until (exclusive)").fill("2028-03-01");
    await button("Apply filters").click();
    await button("Set default period").click();
    await button("Filters").click();
    await label("Linked filter").selectOption({ label: "Store" });
    await button("Apply changes").click();
    await expect(page.locator(".kpi")).toContainText("25");
    tab = "Regions";
    await button("+ Add page").click();
    await button("+ Add widget").click();
    await label("Widget type").selectOption("bar");
    await label("Group by").selectOption("store");
    await button("Apply changes").click();
    await expect(page.locator(".plot svg")).toBeVisible();
    await button("Save draft").click();
    await expect(page.locator(".status")).toContainText("r2");
    await viewer.goto(origin + "/#" + pid + "/overview");
    await viewer.reload();
    await expect(viewer.getByText("No dashboards yet.")).toBeVisible();
    const stale = await page.context().newPage();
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
    await label("Store", viewer).fill("north");
    await button("Apply filters", viewer).click();
    await expect(viewer.locator(".kpi")).toContainText("20");
    await button("Edit dashboard").click();
    tab = "Private changes";
    await button("Rename page").click();
    await button("Save draft").click();
    await expect(page.locator(".status")).toContainText("r4");
    await viewer.reload();
    await expect(button("Overview", viewer)).toBeVisible();
    for (const width of [390, 768, 1440]) {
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
    await restart();
    await login(viewer, "reader");
    await viewer.goto(url);
    await expect(viewer.locator(".kpi")).toContainText("25");
    await viewer.close();
    await editorContext.close();
  });
});
