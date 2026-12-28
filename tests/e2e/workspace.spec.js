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
    await field("Reporting time zone").fill("Europe/Oslo");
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
