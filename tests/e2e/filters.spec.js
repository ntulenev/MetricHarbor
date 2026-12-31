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
    const store=page.getByRole("combobox",{name:"Store",exact:true});
    const picker=page.getByRole("listbox",{name:"Store values"});
    await store.click();
    await expect(picker.getByRole("option",{name:"south"})).toBeVisible();
    await store.fill("nor");
    await expect(picker.getByRole("option",{name:"south"})).toHaveCount(0);
    await store.press("ArrowDown");
    await store.press("Enter");
    await expect(picker.getByRole("option",{name:"north"})).toHaveAttribute("aria-selected","true");
    await picker.getByRole("option",{name:"south"}).click();
    await store.press("Escape");
    await expect(picker).toBeHidden();
    await button("Apply filters").click();
    const applied=page.locator('.explore-row button[title="Remove filter"]');
    await expect(applied).toContainText("Store Â· north or south");
    await expect(kpi).toContainText("335");
    await button("Clear Store").click();
    await expect(store).toHaveValue("");
    await button("Apply filters").click();
    await expect(applied).toHaveCount(0);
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
    await expect(applied).toContainText("south");
    await expect(kpi).toContainText("107");
    await button("Reset filters").click();
    await expect(kpi).toContainText("335");
  });
});
