import {test,expect} from "@playwright/test";
import {isolated} from "../../build/isolated.mjs";
import {readFileSync} from "node:fs";

test("move a standard to a private project and resume without duplicates",async({page})=>{
  await isolated(async({origin,sql,token})=>{
    sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
    const admin=sql("select id from users where subject='owner'");
    const auth=await token("owner");
    const headers={authorization:"Bearer "+auth,"content-type":"application/json"};
    const root=origin+"/api/v1/projects";
    const p=await (await fetch(root,{method:"POST",headers,
      body:JSON.stringify({name:"Destination",slug:"destination",admin})})).json();
    const link=name=>page.getByRole("link",{name,exact:true});
    const button=name=>page.getByRole("button",{name,exact:true});
    await page.goto(origin);
    for(const name of ["Sign in","owner","Online Store","Project setup"])await link(name).click();
    await button("Project standards").press("Enter");
    await page.getByText("Export a versioned project standard").press("Enter");
    await page.getByLabel("Standard name").fill("Operations");
    await page.locator("input[name=dataset]").first().check();
    await page.locator("input[name=board]").first().check();
    const pending=page.waitForEvent("download");
    await button("Download standard").click();
    const buffer=readFileSync(await (await pending).path());
    const kit=JSON.parse(buffer);
    expect(kit.layouts.length).toBe(1);
    expect(kit.schemas.length).toBe(1);
    expect(kit.metrics.length).toBeGreaterThan(0);
    const upload=async()=>{
      await button("Project standards").click();
      await page.getByLabel("Project standard file").setInputFiles({name:"kit.json",mimeType:"application/json",buffer});
    };
    await page.goto(origin+"/destination/overview/setup");
    await upload();
    page.on("dialog",d=>d.accept());
    const dataset=kit.schemas[0].key,metric=kit.metrics[0].key;
    await button("Create · "+dataset).click();
    await button("Create · "+metric).click();
    await expect(page.getByText(/Applied here/)).toContainText(metric);
    await page.reload();
    await upload();
    await expect(page.getByText("Matched",{exact:false}).first()).toBeVisible();
    await expect(button("Create · "+metric)).toHaveCount(0);
    expect((await (await fetch(root+"/"+p.id+"/metrics",{headers})).json()).length).toBe(1);
    await page.setViewportSize({width:360,height:800});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await button("Map layout to local metrics").press("Enter");
    await expect(page.getByRole("heading",{name:"Map a template"})).toBeVisible();
  });
});
