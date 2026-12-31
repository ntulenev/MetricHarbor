import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { isolated } from "../../build/isolated.mjs";

test("harbour themes, responsive charts and dashboard filters", async ({ page }) => {
  await isolated(async ({ origin, sql }) => {
    sql(readFileSync("src/Persistence/Demo/setup.sql", "utf8"));
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const button = (name) => page.getByRole("button", { name, exact: true });
    const link = (name) => page.getByRole("link", { name, exact: true });
    const charts = page.locator(".plot svg");
    const line = page.locator(".widget-body").filter({ has: page.locator(".plot") }).first();
    const revenue = page.locator(".kpi").last();

    const reads=[];
    page.on("request",r=>{if(/\/(series|data)\?/.test(r.url()))reads.push(r.url())});
    async function checkLayout(width) {
      await page.setViewportSize({ width, height: 900 });
      await expect(charts).toHaveCount(2);
      await expect.poll(() => page.evaluate(() => {
        const issues = [];
        if (document.documentElement.scrollWidth > innerWidth) issues.push("page overflow");
        if (document.querySelectorAll(".plot svg").length !== 2) issues.push("redrawing");
        for (const body of document.querySelectorAll(".widget-body")) {
          if (body.scrollWidth > body.clientWidth || body.scrollHeight > body.clientHeight + 2)
            issues.push("widget overflow");
        }
        for (const plot of document.querySelectorAll(".plot")) {
          const key = plot.previousElementSibling;
          const area = plot.getBoundingClientRect();
          if (!key.hidden && key.getBoundingClientRect().bottom > area.top)
            issues.push("overlapping key");
          const labels = Array.from(plot.querySelectorAll("svg text"));
          if (!labels.length) issues.push("missing axis labels");
          for (const [i, label] of labels.entries()) {
            const rect = label.getBoundingClientRect();
            if (rect.left < area.left - 1 || rect.top < area.top - 1 ||
                rect.right > area.right + 1 || rect.bottom > area.bottom + 1)
              issues.push("clipped " + label.textContent);
            for (const other of labels.slice(i + 1)) {
              const next = other.getBoundingClientRect();
              if (Math.min(rect.right, next.right) - Math.max(rect.left, next.left) > 1 &&
                  Math.min(rect.bottom, next.bottom) - Math.max(rect.top, next.top) > 1)
                issues.push("overlap " + label.textContent + " / " + other.textContent);
            }
          }
        }
        return issues;
      }), { message: "Chart geometry at width " + width }).toEqual([]);
      await expect(page.locator(".chart-key").last()).toBeHidden();
    }

    await page.goto(origin);
    for (const width of [390,1440,1920]) {
      await page.setViewportSize({width,height:900});
      const scene=page.locator(".signin .harbour");
      await expect(scene).toBeVisible();
      expect(await scene.evaluate(svg=>{
        const sky=svg.getBoundingClientRect();
        const halo=svg.querySelector('circle[fill="url(#halo)"]').getBoundingClientRect();
        return halo.top>=sky.top&&halo.left>=sky.left&&halo.right<=sky.right;
      })).toBe(true);
    }
    await button("Toggle theme").click();
    await link("Sign in").click();
    await link("owner").click();
    await link("Online Store").click();
    await link("Sales overview").click();
    await expect(revenue).toContainText("12,365");
    await expect(page.locator(".series-options:visible")).toHaveCount(1);
    const initialReads=reads.length;
    for (const theme of ["dark", "light"]) {
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await checkLayout(1888);
      await checkLayout(1440);
      await expect.poll(()=>revenue.evaluate(tile=>getComputedStyle(tile).justifyContent)).toBe("center");
      await expect(line.locator("svg text").filter({ hasText: /^north$/ })).toBeVisible();
      await expect(line.locator(".chart-key")).toBeHidden();
      await line.getByRole("button",{name:"Series",exact:true}).click();
      const menu=page.getByRole("dialog",{name:"Visible series"});
      await menu.getByRole("button",{name:"Only"}).first().click();
      await expect(menu.getByRole("button",{name:"south"})).toHaveAttribute("aria-pressed","false");
      await menu.getByRole("button",{name:"Show all"}).click();
      await menu.getByRole("button",{name:"Close"}).click();
      const plot=line.locator(".plot");
      const readout=line.locator(".chart-reading");
      await plot.hover();
      await expect(readout).toBeVisible();
      await expect(readout).toContainText("orders");
      await expect(readout).toContainText("north");
      await plot.press("End");
      await expect(readout).toContainText("2028-02-29");
      await expect(readout).toContainText("20 orders");
      await expect.poll(async()=>{
        const chart=await plot.boundingBox(),box=await readout.boundingBox();
        return !!box&&box.y>=chart.y+chart.height;
      }).toBe(true);
      const ticks=await plot.locator("svg text").filter({hasText:/^[0-9.,]+$/}).evaluateAll(nodes=>
        nodes.map(node=>node.getBoundingClientRect().bottom));
      expect(ticks.length).toBeGreaterThan(1);
      expect((await readout.boundingBox()).y).toBeGreaterThanOrEqual(Math.max(...ticks));
      await plot.press("ArrowLeft");
      await expect(readout).toContainText("2028-02-28");
      await plot.press("Escape");
      await expect(readout).toBeHidden();
      const bar=page.locator(".plot").last();
      await bar.press("Home");
      await expect(page.locator(".chart-reading").last()).toContainText("north");
      await bar.press("End");
      await expect(page.locator(".chart-reading").last()).toContainText("south");
      await bar.press("Escape");
      await checkLayout(360);
      await checkLayout(390);
      await expect(button("north")).toBeVisible();
      await button("north").click();
      await expect(button("north")).toHaveAttribute("aria-pressed", "false");
      await button("north").click();
      await button("south").focus();
      await page.keyboard.press("Shift+Enter");
      await expect(button("north")).toHaveAttribute("aria-pressed","false");
      await page.keyboard.press("Shift+Enter");
      await expect(button("north")).toHaveAttribute("aria-pressed","true");
      await checkLayout(768);
      await checkLayout(1024);
      await button("Toggle theme").click();
    }

    const disclosure = line.locator("summary");
    expect(reads.length).toBe(initialReads);
    await expect(line.locator("table")).toHaveCount(0);
    await disclosure.press("Enter");
    await expect(line.getByRole("row").filter({ hasText: "2028-02-29" })
      .filter({ hasText: "north" })).toContainText("20");
    await disclosure.press("Enter");
    await expect(line.locator("table")).toBeHidden();

    await page.getByLabel("Store", { exact: true }).fill("north");
    await page.getByLabel("From", { exact: true }).fill("2028-02-29");
    await button("Apply filters").click();
    await expect(page.locator(".kpi").first()).toContainText("20");
    await expect(page.locator(".widget-scope").first()).toContainText("north");
    await expect(page.locator(".widget-scope").last()).toContainText("Unfiltered");
    await button("Toggle theme").click();
    await button("Regions").click();
    await expect(page.getByLabel("Store", { exact: true })).toHaveValue("north");
    await expect(page.getByRole("cell", { name: "Hills" })).toHaveCount(0);
    await page.goBack();
    await expect(page.locator(".kpi").first()).toContainText("20");
    await expect(page.getByLabel("Store", {exact:true})).toHaveValue("north");
    await page.goForward();
    await expect(page.getByLabel("Store", {exact:true})).toHaveValue("north");
    await button("Reset filters").click();
    await expect(page.getByRole("cell", { name: "Hills", exact: true }).last()).toBeVisible();

    await button("Edit dashboard").click();
    await expect(button("Preview as viewer")).toBeVisible();
    await expect(button("Overview")).toBeHidden();
    await page.locator(".tree summary").press("Enter");
    await button("Overview").click();
    await button("Edit").first().click();
    await button("Display").click();
    await page.getByLabel("Widget title", { exact: true }).fill("Orders received");
    await button("Apply changes").click();
    await button("Toggle theme").click();
    await expect(page.locator(".status")).toContainText("Unsaved changes");
    await expect(page.locator(".widget-title").first()).toContainText("Orders received");
    await checkLayout(1024);
    await checkLayout(1280);
    const tree=page.locator(".tree");
    const canvas=page.locator(".designer .canvas");
    const area=await canvas.boundingBox();
    expect((await tree.boundingBox()).x).toBeLessThan(area.x);
    expect((await page.locator(".widget-body").first().boundingBox()).y).toBeLessThan(700);
    await tree.locator("summary").press("Enter");
    await expect(button("Rename page")).toBeHidden();
    await expect.poll(async()=>(await canvas.boundingBox()).width).toBeGreaterThan(area.width);
    await tree.locator("summary").press("Enter");
    await expect(button("Rename page")).toBeVisible();
    await checkLayout(1680);
    await page.locator(".widget-title").filter({hasText:"Daily orders"}).getByRole("button",{name:"Edit"}).click();
    await page.getByLabel("Widget type", {exact:true}).selectOption("bar");
    await button("Apply changes").click();
    const previews=[];
    page.on("request",r=>{if(r.url().includes("/preview?"))previews.push(r.url())});
    await button("Preview as viewer").click();
    await expect(page.locator("#navigation")).toBeHidden();
    await expect(page.locator("article > header > strong")).toBeHidden();
    await expect(page.locator("article > header > .lucide")).toBeHidden();
    await expect(link("project dashboards")).toHaveAttribute("href","/online-store");
    await expect(page.locator(".preview-scope")).toContainText("sign in as a viewer");
    await expect(line.locator(".bar-key")).toHaveCount(2);
    await expect(line.locator("pattern")).toHaveCount(1);
    await expect(line.locator('[data-trace="1"] > path')).toHaveAttribute("fill",/^url\(#harbor-bars-/);
    await page.setViewportSize({width:390,height:844});
    await expect(line.getByRole("button",{name:"Next range"})).toBeEnabled();
    await line.getByRole("button",{name:"Next range"}).click();
    await line.getByRole("button",{name:"All",exact:true}).click();
    await expect(line.getByRole("button",{name:"Next range"})).toBeDisabled();
    await page.setViewportSize({width:1680,height:900});
    expect(previews).toHaveLength(1);
    expect(previews[0]).toContain("/pages/");
    await expect(page.locator(".published-grid").first()).toBeVisible();
    await page.getByLabel("Store", {exact:true}).fill("north");
    await button("Apply filters").click();
    await expect(line.locator(".chart-key")).toHaveText("north");
    await expect(line.locator(".bar-key")).toHaveCount(1);
    await expect(line.locator(".line-key")).toHaveCount(0);
    await expect(link("Members")).toBeHidden();
    await button("Back to designer").click();
    await page.setViewportSize({ width: 390, height: 844 });
    await button("Menu").click();
    await expect(link("Members")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(link("Members")).toBeHidden();
    expect(errors).toEqual([]);
  });
});
