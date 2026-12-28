import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { isolated } from "../../build/isolated.mjs";

test("review settings against a competing change and preserve project links", async ({page}) => {
  await isolated(async ({origin,sql})=>{
    sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
    const button = name=>page.getByRole("button",{name,exact:true});
    const link = name=>page.getByRole("link",{name,exact:true});
    const field = name=>page.getByLabel(name,{exact:true});
    await page.goto(origin);
    await link("Sign in").click();
    await link("owner").click();
    await link("Online Store").click();
    const workspace=page.url();
    await link("Project settings").click();
    await field("Project name").fill("Retail");
    await field("Display time zone").fill("Europe/Oslo");
    await button("Review changes").click();
    sql("update projects set name='Market',revision=revision+1 where slug='online-store'");
    await button("Save settings").click();
    await expect(page.getByText("A newer version was saved")).toBeVisible();
    await expect(page.getByRole("cell",{name:"Market",exact:true})).toBeVisible();
    await button("Review changes").click();
    await button("Save settings").click();
    await expect(field("Project name")).toHaveValue("Retail");
    await page.goto(workspace);
    await link("Sales overview").click();
    await expect(page.locator(".kpi").first()).toContainText("335");
  });
});

test("manage a delivery, inspect health and recover a publication without publishing",async({page})=>{
  test.setTimeout(240000);
  await isolated(async({origin,sql})=>{
    sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
    const button=name=>page.getByRole("button",{name,exact:true});
    const link=name=>page.getByRole("link",{name,exact:true});
    await page.goto(origin);
    await link("Sign in").click();
    await link("owner").click();
    await link("Online Store").click();
    await link("Imports and migration").click();
    await page.locator("input[type=file]").setInputFiles({name:"delivery.csv",mimeType:"text/csv",
      buffer:Buffer.from("observedAt,store,region,count,revenue\n2028-03-01T10:00:00Z,north,Sea,4,50\n")});
    await button("Map columns").click();
    await button("Validate file").click();
    await expect(page.getByText("1 new · 0 changed · 0 unchanged")).toBeVisible();
    for(const action of ["begin-file","stage"]){
      const lost=page.waitForEvent("requestfailed",r=>r.url().includes("/"+action+"/"));
      await page.route("**/"+action+"/*",async route=>{
        expect((await route.fetch()).ok()).toBe(true);
        await route.abort("failed");
      },{times:1});
      await button("Stage rows").click();
      await lost;
      await expect(page.getByRole("alert").first()).toBeVisible();
    }
    const final=Promise.withResolvers();
    const resume=Promise.withResolvers();
    await page.route("**/stage/*",async route=>{
      const response=await route.fetch();
      final.resolve();
      await resume.promise;
      await route.fulfill({response});
    },{times:1});
    await button("Stage rows").click();
    await final.promise;
    await button("Pause after chunk").click();
    resume.resolve();
    await expect(button("Apply validated rows")).toHaveCount(1);
    expect(sql("select count(*) from project_jobs where operation='file'")).toBe("1");
    page.once("dialog",dialog=>dialog.accept());
    await button("Apply validated rows").click();
    await expect(page.getByText(/file · complete/)).toBeVisible();
    await link("Project health").click();
    await expect(page.getByRole("heading",{name:"Access review"})).toBeVisible();
    await button("Review observations").click();
    await page.getByLabel("Date in UTC").fill("2028-02-29");
    await button("Find rows").click();
    await expect(page.getByText(/^3 shown/)).toBeVisible();
    await page.getByLabel("Value for south / Hills").fill("7");
    await page.getByLabel("Correction reason").fill("Discarded change");
    page.once("dialog",dialog=>dialog.dismiss());
    await button("Find rows").click();
    await expect(page.getByLabel("Correction reason")).toHaveValue("Discarded change");
    page.once("dialog",dialog=>dialog.accept());
    await button("Find rows").click();
    await expect(page.getByLabel("Correction reason")).toHaveValue("");
    await page.getByLabel("Value for south / Hills").fill("7");
    await page.getByLabel("Correction reason").fill("Synthetic count");
    await button("Review correction").click();
    await button("Apply correction").click();
    await expect(button("Undo batch")).toBeVisible();
    await link("Dashboards").click();
    await button("Favorite Sales overview").click();
    await expect(button("Favorite Sales overview")).toHaveAttribute("aria-pressed","true");
    await link("Sales overview").click();
    await page.getByLabel("From",{exact:true}).fill("2028-02-29");
    await button("Apply filters").click();
    await expect(page.locator(".kpi").first()).toContainText("27");
    await button("Save view").click();
    await button("Reset filters").click();
    await button("Load saved view").click();
    await expect(page.locator(".kpi").first()).toContainText("27");
    await button("About Orders delivered").click();
    await expect(page.getByRole("dialog",{name:"Orders delivered"}).getByLabel("Compare with").locator("option").filter({hasText:"credits"})).toHaveCount(0);
    const file=page.waitForEvent("download");
    await button("Download values").click();
    const downloaded=await file;
    expect(downloaded.suggestedFilename()).toBe("metric-values.csv");
    const csv=readFileSync(await downloaded.path(),"utf8");
    expect(csv).toContain('"Page filters","Local filters","Effective filters","Conflict"');
    expect(csv).toContain('"27"');
    await button("Close").click();
    await button("Edit dashboard").click();
    await button("Save draft").click();
    await expect(page.locator(".status")).toContainText("Draft · r4");
    await button("Publication history").click();
    await button("Compare r3").click();
    await expect(page.getByText("Current draft · r4")).toBeVisible();
    await button("Restore as new draft").click();
    await expect(page.locator(".status")).toContainText("Draft · r5");
    expect(sql("select max(published) from dashboards")).toBe("3");
    await button("Preview as viewer").click();
    await expect(page.locator(".kpi").first()).toContainText("337");
    await button("About Orders delivered").click();
    await expect(link("Delivery health")).toHaveCount(0);
    await expect(link("Members")).toBeHidden();
    await button("Close").click();
    for(const width of [1440,768,390,360]){
      await page.setViewportSize({width,height:900});
      await expect(page.locator(".plot svg")).toHaveCount(2);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    }
  });
});
