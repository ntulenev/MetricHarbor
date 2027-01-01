import { readFileSync } from "node:fs";
import {templateDemo,mapLocal} from "./template-demo.mjs";
import {exploreDemo} from "./explore-demo.mjs";
import {goalsDemo} from "./goals-demo.mjs";
import { chromium, expect } from "@playwright/test";
import { isolated } from "./isolated.mjs";
import { checkLocalAccess } from "../examples/local-access.mjs";

// Capture the real portal in a new database. Never read a user's workspace.
await isolated(async ({ origin, issuer, sql, restart, token }) => {
  sql(readFileSync("src/Persistence/Demo/setup.sql", "utf8"));
  const operator = await fetch(origin + "/api/v1/me", {
    headers: { Authorization: "Bearer " + await token("operator") },
  });
  const account = (await operator.json()).account;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ locale: "en-US", timezoneId: "UTC" });
    const byRole = (role, name) => page.getByRole(role, { name, exact: true });
    const button = (name) => byRole("button", name);
    const link = (name) => byRole("link", name);
    const field = (name) => page.getByLabel(name, { exact: true });
    page.setDefaultTimeout(75000);
    const errors = [];
    const inspect = process.argv.includes("--inspect");
    page.on("pageerror", (e) => errors.push(e.message));

    async function settle() {
      // Let media-query callbacks replace the grid, then wait for the data and SVGs.
      await page.evaluate(() => new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await page.waitForFunction(() =>
        !document.body.innerText.includes("Loading…") &&
        [...document.querySelectorAll(".plot")].every((plot) => plot.querySelector("svg text")));
      await expect(page.locator(".error")).toHaveCount(0);
    }

    async function capture(name, width = 1360, height = 720) {
      await page.mouse.move(0, 0);
      await page.setViewportSize({ width, height });
      await page.waitForLoadState("networkidle");
      await page.evaluate(() => document.fonts.ready);
      await settle();
      // Keep the fixed navigation as tall as the document, including long editors.
      const content = await page.evaluate(() => document.documentElement.scrollHeight);
      if (content > height) await page.setViewportSize({ width, height: content });
      await page.evaluate(() => window.scrollTo(0, 0));
      await settle();
      await page.screenshot({
        path: "docs/screenshots/" + name + ".png",
        animations: "disabled",
        fullPage: true,
      });
      console.log("Captured", name);
      if (inspect) {
        const initial=await page.locator("html").getAttribute("data-theme");
        const toggle=()=>page.locator(".theme-switch").first().evaluate(button=>button.click());
        for(const theme of [initial,initial==="dark"?"light":"dark"]){
          if(theme!==initial)await toggle();
          await expect(page.locator("html")).toHaveAttribute("data-theme",theme);
          for (const w of new Set([360,390,768,1024,1280,width,1680])) {
            await page.setViewportSize({ width: w, height: 900 });
            await settle();
            const issues = await page.evaluate(() => {
              const issues = [];
              const footer=document.querySelector('aside footer');
              if(innerWidth>850&&footer&&footer.getBoundingClientRect().bottom>innerHeight+1) issues.push('footer clipped');
              if (document.documentElement.scrollWidth > innerWidth) issues.push("page overflows");
              for (const el of document.querySelectorAll("button, .kpi, .widget-body, .widget-title, .plot, .tabs, .panel, .overflow, .grid-stack-item-content")) {
                if (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2)
                  issues.push([el.className || el.textContent.trim(), el.scrollWidth-el.clientWidth, el.scrollHeight-el.clientHeight]);
              }
              return issues;
            });
            if (issues.length) errors.push({ name, theme, width: w, issues });
            if ([390, 1024].includes(w)) await page.screenshot({
              path: "src/Host.Tests/bin/TestRuns/gallery/" + name + "-" + theme + "-" + w + ".png",
              fullPage: true, animations: "disabled",
            });
          }
        }
        await toggle();
        await page.setViewportSize({width,height});
        await settle();
      }
    }

    await page.goto(origin);
    await link("Sign in").waitFor();
    await capture("sign-in", 1440, 900);
    await button("Toggle theme").click();
    await capture("sign-in-night", 1440, 900);
    await button("Toggle theme").click();
    await link("Sign in").click();
    await link("owner").click();
    await link("Online Store").waitFor();
    await capture("projects", 1280, 630);
    await link("Portal admin").click();
    await button("Create project").waitFor();
    await capture("portal-admin");

    await link("Online Store").click();
    await link("Sales overview").waitFor();
    await capture("dashboards");
    await link("Project settings").click();
    await field("Project name").waitFor();
    await capture("settings",1440,940);
    await link("Backups").click();
    await button("Copy configuration").waitFor();
    await capture("backups",1440,940);
    await link("Imports and migration").click();
    await button("Map columns").waitFor();
    await capture("imports",1440,940);
    await page.locator("input[type=file]").setInputFiles({name:"delivery.csv",mimeType:"text/csv",
      buffer:Buffer.from("observedAt,store,region,count,revenue\n2028-03-01T10:00:00Z,north,Sea,4,50\n")});
    await button("Map columns").click();
    await button("Validate file").waitFor();
    await capture("mapping",1440,940);
    await button("Validate file").click();
    await button("Stage rows").waitFor();
    await capture("delivery-preview",1440,940);
    await button("Back").click();
    await button("Cancel").click();
    await link("Project health").click();
    await button("Review observations").waitFor();
    await capture("health",1440,940);
    await button("Review observations").click();
    await field("Date in UTC").fill("2028-02-29");
    await button("Find rows").click();
    await page.getByText(/^3 shown/).waitFor();
    await capture("corrections",1440,940);
    await link("Dashboards").click();
    await button("Edit").click();
    await button("Publication history").click();
    await button("Compare r3").click();
    await button("Restore as new draft").waitFor();
    await capture("history",1440,940);
    await link("Dashboards").click();
    await link("Sales overview").waitFor();
    await link("Sales overview").click();
    await page.locator(".plot svg").nth(1).waitFor();
    const sales = page.url();
    await capture("sales-overview", 1440, 980);
    await page.setViewportSize({ width: 1440, height: 1060 });
    await page.waitForLoadState("networkidle");
    await settle();
    const trend = page.locator(".plot").first();
    const reading = page.locator(".chart-reading").first();
    await trend.press("End");
    await expect(reading).toContainText("2028-02-29");
    await settle();
    await expect(reading).toBeVisible();
    await expect(page.locator(".kpi").first()).toContainText("335");
    await page.screenshot({ path: "docs/screenshots/chart-reading.png", animations: "disabled" });
    await expect(reading).toBeVisible();
    await trend.press("Escape");

    await field("From").fill("2028-02-29");
    await field("Store").fill("north");
    await button("Apply filters").click();
    await expect(page.locator(".kpi").first()).toContainText("20");
    await capture("filtered-sales", 1440, 980);
    await button("Reset filters").click();
    await expect(page.locator(".kpi").first()).toContainText("335");
    await button("Regions").click();
    await page.getByText("Regional sales", { exact: true }).waitFor();
    await capture("regions", 1360, 820);

    await button("Edit dashboard").click();
    await button("Preview as viewer").waitFor();
    await button("Overview").click();
    await page.locator(".widget-title").filter({ hasText: "Daily orders" })
      .getByRole("button", { name: "Edit" }).click();
    await button("Apply changes").waitFor();
    await capture("designer", 1680, 1070);
    await button("Preview as viewer").click();
    await button("Back to designer").waitFor();
    await capture("preview", 1440, 980);
    await button("Back to designer").click();

    await link("Datasets").click();
    await link("Orders").waitFor();
    await capture("datasets");
    await link("Orders").click();
    await field("Search values").fill("384");
    const ordersUrl = page.url();
    await button("Search").click();
    await expect(byRole("cell", "384")).toHaveCount(2);
    await expect(button("Edit")).toHaveCount(2);
    await button("Edit").first().click();
    await button("Save row").waitFor();
    await expect(field("Revenue")).toHaveValue("384");
    await page.locator(".receipt summary").first().click();
    await expect(page.locator(".receipt").first()).toContainText("Observation range");
    await capture("observations", 1500, 890);

    await link("Datasets").click();
    await button("New dataset").click();
    await field("Dataset name").fill("Shipments");
    await field("Code").fill("shipments");
    await field("Label").fill("Warehouse");
    await field("Field code").fill("warehouse");
    await field("Usage").selectOption("Row key");
    await field("Allowed values, comma separated").fill("north,south");
    await button("Add field").click();
    await field("Label").last().fill("Units");
    await field("Field code").last().fill("units");
    await field("Type").last().selectOption("number");
    await field("Field code").last().blur();
    await capture("dataset-builder", 1480, 750);

    await link("Metrics").click();
    const orders = page.getByRole("row").filter({ hasText: "volume" })
      .filter({ hasText: "sum" });
    await orders.getByRole("button", { name: "Preview" }).click();
    await field("From").fill("2028-02-29");
    await field("Until (exclusive)").fill("2028-03-01");
    await button("Calculate").click();
    await expect(page.locator("output")).toHaveText("25 orders");
    await capture("metrics");
    const preview = page.getByRole("dialog", { name: "Orders", exact: true });
    await preview.getByRole("button", { name: "Close", exact: true }).click();
    await expect(preview).toHaveCount(0);
    await orders.getByRole("button", { name: "Revise" }).click();
    await button("Save metric").waitFor();
    await capture("metric-editor", 1440, 820);

    await link("Members").click();
    await button("Assign role").waitFor();
    const membersUrl = page.url();
    await field("Account").selectOption(account.id);
    await field("Role").selectOption("editor");
    await capture("members");
    await button("Assign role").click();
    await byRole("cell", "operator").waitFor();
    await page.getByRole("checkbox",{name:/Sales overview/}).check();
    await button("Review visitor access").click();
    await button("Approve visitor access").click();
    const publicUrl = await field("Public viewer link").inputValue();
    await capture("sharing", 1360, 900);
    await page.goto(publicUrl);
    await link("Sales overview").click();
    await expect(page.locator(".kpi").first()).toContainText("335");
    await expect(button("Edit dashboard")).toHaveCount(0);
    await capture("public-viewer", 1440, 980);
    await page.goto(membersUrl);
    await button("Disable anonymous viewing").click();
    await button("Review visitor access").waitFor();
    await link("Integrations").click();
    await field("Subject").fill("sample-reader");
    await field("Expires (local time)").fill(
      new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10) + "T12:00",
    );
    await field("Orders").check();
    await button("Grant access").click();
    await button("Revoke").waitFor();
    await field("Subject").fill("sample-writer");
    await field("Profile").selectOption("writer");
    await field("Expires (local time)").fill(
      new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10) + "T12:00",
    );
    await field("Orders").check();
    await capture("integrations");
    await button("Grant access").click();
    await expect(button("Revoke")).toHaveCount(2);
    const results = await checkLocalAccess(ordersUrl, origin, issuer);
    expect(results).toEqual({ rest: 25, mcp: 25, dataset: "Orders" });
    console.log("Verified example", results);
    await page.reload();
    await expect(button("Revoke")).toHaveCount(2);
    await capture("grants");
    await link("Audit log").click();
    await page.getByText("demo.setup", { exact: true }).waitFor();
    await capture("audit", 1550);

    await link("Projects").click();
    await link("Engineering").click();
    await link("Delivery overview").click();
    await page.locator(".plot svg").nth(1).waitFor();
    await button("Toggle theme").click();
    await page.locator('html[data-theme="dark"] .plot svg').nth(1).waitFor();
    await capture("delivery-overview", 1440, 980);
    await button("Services").click();
    await page.getByText("Service performance", { exact: true }).waitFor();
    await capture("services", 1360, 820);

    const explore=await exploreDemo(origin,token);
    await page.goto(explore.link);
    await page.setViewportSize({width:1440,height:940});
    const weekly=page.locator(".plot").first();
    await expect(weekly.locator("svg")).toBeVisible();
    await weekly.press("End");
    const open=button("Open details for Platform").first();
    await open.waitFor();
    await capture("weekly-detail",1440,940);
    await button("Toggle theme").click();
    const teamFilter=page.getByRole("combobox",{name:"Team",exact:true});
    await teamFilter.click();
    await expect(page.getByRole("option",{name:"Product",exact:true})).toBeVisible();
    await capture("filter-selection",1280,920);
    await teamFilter.press("Escape");
    await button("Toggle theme").click();
    await weekly.press("End");
    await open.click();
    await expect(page.locator(".rank-controls")).toContainText("1 of 2 groups");
    await button("Show all groups").click();
    await capture("service-ranking-night",1440,1100);
    await button("Toggle theme").click();
    await capture("service-ranking",1440,1100);
    await button("Toggle theme").click();

    const goals=await goalsDemo(origin,token);
    await page.goto(goals.link);
    await page.locator(".plot svg").nth(1).waitFor();
    await expect(page.locator(".period-change").first()).toContainText("-3 pp");
    await capture("delivery-targets-night",1440,1080);
    await button("Toggle theme").click();
    await page.locator('html[data-theme="light"] .plot svg').nth(1).waitFor();
    await capture("delivery-targets",1440,1080);
    await capture("delivery-targets-mobile",390,844);
    const example=await templateDemo(origin,token);
    await page.setViewportSize({width:1440,height:940});
    await page.goto(origin+"/#"+example.destination.id+"/metrics");
    await field("Search metrics").fill("Delivery");
    await button("Search").click();
    await page.locator("tbody tr").filter({hasText:"Deployments"}).locator("summary").click();
    await capture("metric-discovery",1440,860);
    await link("Dashboards").click();
    await button("Use a template").click();
    await field("Template file").setInputFiles(example.file);
    await mapLocal(page);
    await capture("template-mapping",1440,1050);
    await button("Preview draft").click();
    await expect(page.locator(".kpi")).toContainText(String(example.expected));
    await capture("template-review",1440,1080);
    await button("Toggle theme").click();
    await capture("template-review-night",1440,1080);
    await button("Toggle theme").click();
    await button("Cancel").click();
    await button("Use a template").waitFor();
    await restart(true);
    await page.goto(origin);
    await page.reload();
    await link("Online Store").waitFor();
    await page.goto(sales);
    await page.locator(".plot svg").nth(1).waitFor();
    await expect(button("Edit dashboard")).toHaveCount(0);
    await capture("visitor", 1440, 980);
    await capture("mobile", 390, 844);
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
});
