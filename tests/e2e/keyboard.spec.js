import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { isolated } from "../../build/isolated.mjs";

test("keyboard access to schema, receipt, dependencies, publication, filters and revocation", async ({ page }) => {
  await isolated(async ({ origin, sql }) => {
    sql(readFileSync("src/Persistence/Demo/setup.sql", "utf8"));
    const link = (name) => page.getByRole("link", { name, exact: true });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const field = (name) => page.getByLabel(name, { exact: true });
    // Tab through the real focus order. Do not programmatically focus the target.
    async function reach(target) {
      await expect(target).toBeVisible();
      for (let step = 0; step < 150; step++) {
        if (await target.evaluate((element) => element === document.activeElement)) return;
        await page.keyboard.press("Tab");
      }
      throw Error("Unreachable with Tab: " + target);
    }
    async function activate(target) {
      await reach(target);
      await page.keyboard.press("Enter");
    }
    async function type(name, value) {
      await reach(field(name));
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.type(value);
    }

    await page.goto(origin);
    await activate(link("Sign in"));
    await activate(link("owner"));
    await activate(link("Online Store"));
    await activate(link("Datasets"));
    await activate(button("New dataset"));
    await type("Dataset name", "Dispatches");
    await type("Code", "dispatches");
    await type("Label", "Destination");
    await type("Field code", "destination");
    await reach(field("Usage"));
    await page.keyboard.press("ArrowDown");
    await activate(button("Create dataset"));
    await expect(page.getByRole("heading", { name: "Dispatches" })).toBeVisible();
    await activate(link("Datasets"));
    await activate(link("Orders"));
    await activate(page.locator(".receipt summary").first());
    const batch = await page.locator(".receipt p").first().innerText();
    const id = batch.split(" · ")[1];
    await type("Batch ID", "00000000-0000-4000-8000-000000000001");
    await activate(button("Find receipt"));
    await expect(page.locator(".receipt")).toHaveCount(0);
    await type("Batch ID", id);
    await activate(button("Find receipt"));
    await expect(page.locator(".receipt")).toHaveCount(1);
    await activate(button("All imports"));
    await activate(page.locator("summary").filter({ hasText: "Schema settings" }));
    await activate(button("Check affected widgets"));
    await expect(page.getByRole("listitem").filter({ hasText: "Draft ·" }).first()).toContainText("Sales overview");
    await expect(page.getByRole("listitem").filter({ hasText: "Published ·" }).first()).toContainText("Sales overview");
    await activate(link("Dashboards"));
    await activate(link("Sales overview"));
    await activate(button("Edit dashboard"));
    page.once("dialog", (dialog) => dialog.accept());
    await activate(button("Publish"));
    await expect(button("Edit dashboard")).toBeVisible();
    await activate(link("Members"));
    await reach(page.getByRole("checkbox",{name:/Sales overview/}));
    await page.keyboard.press("Space");
    await activate(button("Review visitor access"));
    await activate(button("Approve visitor access"));
    const address = await field("Public viewer link").inputValue();
    await page.goto(address);
    await activate(link("Sales overview"));
    await expect(page.locator(".kpi").first()).toContainText("335");
    await type("Store", "north");
    await activate(button("Apply filters"));
    await expect(page.locator(".kpi").first()).toContainText("228");
    await page.goto(origin);
    await activate(link("Online Store"));
    await activate(link("Members"));
    await activate(button("Disable anonymous viewing"));
    await expect(page.locator(".sharing strong").first()).toHaveText("Private · Sign-in required");
    await expect(button("Disable anonymous viewing")).toHaveCount(0);
    await expect(button("Review visitor access")).toBeVisible();
    await page.goto(address);
    await expect(page.getByRole("heading", { name: "Project unavailable" })).toBeVisible();
  });
});
