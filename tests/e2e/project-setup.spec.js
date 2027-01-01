import {test,expect} from "@playwright/test";
import {isolated} from "../../build/isolated.mjs";
import {readFileSync} from "node:fs";

test("project setup uses current data, keeps dashboards opt-in and denies reader links",async({page,browser})=>{
  await isolated(async({origin,sql})=>{
    sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
    const login=async(target,name)=>{
      await target.goto(origin);
      for(const label of ["Sign in",name,"Online Store"]) await target.getByRole("link",{name:label,exact:true}).click();
    };
    const calls=[];
    const watch=target=>target.on("request",r=>{
      if(r.url().includes("/workspace/health"))calls.push(r.method());
    });
    watch(page);
    await login(page,"owner");
    const link=name=>page.getByRole("link",{name,exact:true});
    const button=name=>page.getByRole("button",{name,exact:true});
    await expect(link("Sales overview")).toBeVisible();
    expect(calls).toEqual([]);
    await link("Project setup").click();
    const progress=page.getByRole("progressbar",{name:"Project setup progress"});
    await expect(progress).toHaveAttribute("value","5");
    await expect(page.getByRole("heading",{name:"First dashboard published"})).toBeVisible();
    await expect(page.getByText(/Operator checklist · 0 of/)).toBeVisible();
    await button("Nerpa guide").click();
    await expect(page.getByLabel("Guide topic")).toHaveValue("overview/setup");
    await page.setViewportSize({width:320,height:760});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
    await button("Close guide").click();
    await page.setViewportSize({width:1440,height:960});
    await button("Refresh progress").click();
    await expect.poll(()=>calls.length).toBe(2);
    await expect(progress).toHaveAttribute("value","5");
    const setup=page.url();
    const reader=await browser.newPage();
    try{
      watch(reader);
      await login(reader,"reader");
      await expect(reader.getByRole("link",{name:"Sales overview"})).toBeVisible();
      await expect(reader.getByRole("link",{name:"Project setup"})).toHaveCount(0);
      await reader.goto(setup);
      await expect(reader.getByRole("heading",{name:"Link unavailable"})).toBeVisible();
      expect(calls).toEqual(["GET","GET"]);
    }finally{await reader.close();}
    await link("Portal admin").click();
    await page.getByLabel("Project name",{exact:true}).fill("Trial workspace");
    await page.getByLabel("Address",{exact:true}).fill("trial");
    await button("Create project").click();
    await link("Project setup").click();
    await expect(progress).toHaveAttribute("value","0");
    await link("Define dataset").click();
    await expect(page.getByLabel("Dataset name")).toBeVisible();
  });
});
