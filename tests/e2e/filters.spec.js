import {test,expect} from "@playwright/test";
import {isolated} from "../../build/isolated.mjs";
import {readFileSync} from "node:fs";

test("search, intersect and clear linked values without accepting a stale read",async({page})=>{
  await isolated(async({origin,sql})=>{
    sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
    await page.goto(origin);
    for(const name of ["Sign in","reader","Online Store","Sales overview"])
      await page.getByRole("link",{name,exact:true}).click();
    const kpi=page.locator(".kpi").first();
    await expect(kpi).toContainText("335");
    const button=name=>page.getByRole("button",{name,exact:true});
    await button("Choose Store values").click();
    const picker=page.getByRole("dialog",{name:"Choose Store"});
    await picker.getByRole("searchbox").fill("nor");
    await picker.getByLabel("north").check();
    await expect(picker.getByLabel("south")).toHaveCount(0);
    await picker.getByRole("searchbox").clear();
    await picker.getByLabel("south").check();
    await button("Apply selection").click();
    await expect(page.locator(".effective-period")).toContainText("north or south");
    await expect(kpi).toContainText("335");
    await button("Clear Store").click();
    const store=page.getByLabel("Store",{exact:true});
    await expect(store).toHaveValue("");
    let release,started;
    const wait=new Promise(resolve=>{release=resolve;});
    const pending=new Promise(resolve=>{started=resolve;});
    await page.route(/\/series\?.*north/,async route=>{
      const response=await route.fetch();
      started();
      await wait;
      await route.fulfill({response}).catch(()=>{});
    });
    await store.fill("north");
    await button("Apply filters").click();
    await pending;
    await store.fill("south");
    await button("Apply filters").click();
    await expect(kpi).toContainText("107");
    release();
    await expect(page.locator(".effective-period")).toContainText("south");
    await expect(kpi).toContainText("107");
    await button("Reset filters").click();
    await expect(kpi).toContainText("335");
  });
});
