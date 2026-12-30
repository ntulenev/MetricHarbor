import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { isolated } from "../../build/isolated.mjs";

test("preserve edits, isolate publication changes and ignore late answers", async ({page}) => {
  await isolated(async ({origin,sql})=>{
    sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
    const button = name=>page.getByRole("button",{name,exact:true});
    const link = name=>page.getByRole("link",{name,exact:true});
    const field = name=>page.getByLabel(name,{exact:true});
    await page.goto(origin);
    await link("Sign in").click();
    await link("owner").click();
    await link("Online Store").click();
    await link("Sales overview").click();
    await button("Regions").click();
    const direct = page.url();
    await button("Edit dashboard").click();
    await expect(button("Regions")).toHaveAttribute("aria-pressed","true");
    page.once("dialog", dialog=>dialog.accept("Pending work"));
    await button("Rename page").click();
    await expect(page.locator(".status")).toContainText("Unsaved");
    page.once("dialog",dialog=>dialog.dismiss());
    await page.goBack();
    await expect(button("Pending work")).toBeVisible();
    page.once("dialog",dialog=>dialog.accept());
    await link("Dashboards").click();
    await expect(link("Sales overview")).toBeVisible();
    await page.goto(direct.replace(/[^/]+$/,crypto.randomUUID()));
    await expect(page.getByRole("heading",{name:"Page unavailable"})).toBeVisible();
    let stale = true;
    const widgets = "**/pages/*/series?*";
    await page.route(widgets, async route=>{
      if(!stale) return route.continue();
      stale = false;
      await route.fulfill({status:412,json:{code:"stale_revision"}});
    });
    await button("Open start page").click();
    await expect(button("Reload dashboard")).toBeVisible();
    await expect(page.locator(".widget-body")).toHaveCount(0);
    await button("Reload dashboard").click();
    await expect(page.locator(".kpi").first()).toContainText("335");
    await page.unroute(widgets);
    await page.route(widgets, async route=>{
      const response = await route.fetch();
      const json = await response.json();
      for(const chart of Object.values(json)){
        if(chart.interval!=="day"||!chart.points[0]?.group)continue;
        chart.points = ["A","B","C","D","E","F"].map((group,i)=>({
          group,date:chart.from,value:i+1,exactValue:String(i+1),
        }));
      }
      await route.fulfill({response,json});
    });
    await page.reload();
    await page.waitForLoadState('networkidle');
    for(const width of [1440,390]){
      await page.setViewportSize({width,height:900});
      await page.waitForLoadState('networkidle');
      const key = page.locator(".chart-key").filter({hasText:"of 6"});
      await expect(key).toContainText("1–4 of 6");
      await key.getByRole("button",{name:"Next groups"}).click();
      await expect(key).toContainText("5–6 of 6");
      await expect(key.getByRole("button",{name:"F",exact:true})).toBeVisible();
      await button("Series").click();
      const picker=page.getByRole("dialog",{name:"Visible series"});
      await picker.getByRole("checkbox",{name:"A",exact:true}).check();
      await picker.getByRole("searchbox").fill("f");
      await picker.getByRole("checkbox",{name:"F",exact:true}).check();
      await picker.getByRole("button",{name:"Compare selected"}).click();
      const comparison=page.locator(".widget-body").filter({hasText:"Browse groups"});
      await comparison.locator(".plot").press("Home");
      await expect(comparison.locator(".reading-label")).toHaveText(["A","F"]);
      await expect(comparison.locator(".reading-line strong")).toHaveText(["1 orders","6 orders"]);
      await comparison.getByRole("button",{name:"F",exact:true}).click();
      await comparison.locator(".plot").press("Home");
      await expect(comparison.locator(".reading-label")).toHaveText(["A"]);
      await button("Browse groups").click();
      await key.getByRole("button",{name:"Previous groups"}).click();
    }
    await page.getByLabel("From",{exact:true}).fill("2027-12-01");
    await button("Apply filters").click();
    await button("Zoom in").click();
    await expect(button("Next range")).toBeEnabled();
    await button("Next range").click();
    await expect(button("Previous range")).toBeEnabled();
    await button("All").click();
    await expect(button("Previous range")).toBeDisabled();
    await page.unrouteAll({behavior:'wait'});
    await page.route(widgets, async route=>{
      const response=await route.fetch();
      const json=await response.json();
      for(const chart of Object.values(json)){
        if(chart.interval!=="day"||!chart.points[0]?.group)continue;
        chart.from="2020-01-01";
        chart.to="2023-01-01";
        const days=Array.from({length:1096},(_,n)=>new Date(Date.UTC(2020,0,n+1)).toISOString().slice(0,10));
        chart.points=Array.from({length:21920},(_,i)=>({
          date:days[Math.floor(i/20)],group:"Channel "+(i%20),value:i,exactValue:String(i)
        }));
      }
      await route.fulfill({response,json});
    });
    await page.reload();
    const dense=page.locator(".widget-body").filter({hasText:"of 20"});
    await expect(dense.locator(".plot svg")).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>performance.getEntriesByName("harbor-plots").length)).toBe(1);
    const summary=dense.locator("summary");
    for(let n=0;n<2;n++){
      await summary.press("Enter");
      await expect(dense.locator("tbody tr")).toHaveCount(100);
      await dense.getByRole("button",{name:"Last",exact:true}).click();
      await expect(dense.locator("tbody tr")).toHaveCount(20);
      await expect(dense.locator("tbody tr").last()).toContainText("21,919");
      await summary.press("Enter");
      await expect(dense.locator("table")).toHaveCount(0);
    }
    await page.unrouteAll({behavior:'wait'});
    await page.setViewportSize({width:1440,height:900});
    await link("Metrics").click();
    await button("Preview").first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByRole("dialog").getByRole("button",{name:"Calculate"})).toBeInViewport();
    const older = Promise.withResolvers();
    const release = Promise.withResolvers();
    const delivered = Promise.withResolvers();
    await page.route("**/metrics/*/values?*",async route=>{
      const response = await route.fetch();
      const json = await response.json();
      const late = json.from === "2028-02-29";
      if(late) {older.resolve(); await release.promise;}
      json.points=[{value:late?17:37,exactValue:late?"17":"37"}];
      await route.fulfill({response,json});
      if(late) delivered.resolve();
    });
    await field("From").fill("2028-02-29");
    await field("Until (exclusive)").fill("2028-03-01");
    await button("Calculate").click();
    await older.promise;
    await field("From").fill("2028-02-28");
    await button("Calculate").click();
    await expect(page.locator("output")).toContainText("37");
    release.resolve();
    await delivered.promise;
    await page.waitForLoadState("networkidle");
    await expect(page.locator("output")).toContainText("37");
    await expect(field("From")).toHaveValue("2028-02-28");
  });
});
