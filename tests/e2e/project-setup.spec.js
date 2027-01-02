import {test,expect} from "@playwright/test";
import {isolated} from "../../build/isolated.mjs";
import {readFileSync} from "node:fs";

test("refresh detects a demoted owner and opens that feed for keyboard reassignment",async({page})=>{
  await isolated(async({origin,sql})=>{
    sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
    const admin=sql("select id from users where subject='owner'");
    const project=sql("select project_id from projects where slug='online-store'");
    sql(`update memberships set role='editor' where project_id='${project}'
          and user_id=(select id from users where subject='editor');
        insert into delivery_expectations(project_id,dataset_id,owner_id,hours)
        select d.project_id,d.id,u.id,744 from datasets d cross join users u
        where d.project_id='${project}' and u.subject='editor';`);
    await page.setViewportSize({width:390,height:844});
    await page.goto(origin);
    for(const name of ["Sign in","owner","Online Store"])
      await page.getByRole("link",{name,exact:true}).click();
    await expect(page.getByRole("link",{name:"Sales overview",exact:true})).toBeVisible();
    await page.getByRole("button",{name:"Menu",exact:true}).press("Enter");
    await page.getByRole("link",{name:"Project setup",exact:true}).press("Enter");
    const checklist=page.locator("summary").filter({hasText:"Operator checklist"});
    await checklist.press("Enter");
    const fix=page.getByRole("link",{name:"Reassign owner"});
    await expect(fix).toHaveCount(0);
    sql(`update memberships set role='viewer' where project_id='${project}'
        and user_id=(select id from users where subject='editor')`);
    const changed=page.waitForResponse(r=>r.url().endsWith("/workspace/health"));
    await page.getByRole("button",{name:"Refresh progress"}).press("Enter");
    await changed;
    await expect(page.locator("a").filter({hasText:"Reassign owner"})).toHaveCount(1);
    if(!await checklist.locator("..").evaluate(el=>el.open))await checklist.press("Enter");
    await fix.press("Enter");
    const lead=page.getByLabel("Responsible member");
    const hours=page.getByLabel("Hours between imports");
    await expect(lead).toHaveValue("");
    await expect(hours).toHaveValue("744");
    await lead.selectOption(admin);
    await hours.fill("0");
    await page.getByRole("button",{name:"Save delivery settings"}).press("Enter");
    await expect(checklist).toBeVisible();
    await expect(page.locator("a").filter({hasText:"Reassign owner"})).toHaveCount(0);
    expect(sql(`select owner_id from delivery_expectations where project_id='${project}' and hours is null`))
      .toBe(admin);
  });
});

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
