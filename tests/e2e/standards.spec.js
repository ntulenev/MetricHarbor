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
    const kit=JSON.parse(readFileSync(await (await pending).path()));
    kit.metrics[0].pin=3;
    const buffer=Buffer.from(JSON.stringify(kit));
    expect(kit.layouts.length).toBe(1);
    expect(kit.schemas.length).toBe(1);
    expect(kit.metrics.length).toBeGreaterThan(0);
    const upload=async()=>{
      await button("Project standards").click();
      await page.getByLabel("Project standard file").setInputFiles({name:"kit.json",mimeType:"application/json",buffer});
    };
    const destinations=[p];
    for(let i=2;i<=5;i++){
      const response=await fetch(root,{method:"POST",headers,
        body:JSON.stringify({name:"Destination "+i,slug:"destination-"+i,admin})});
      expect(response.status).toBe(201);
      destinations.push(await response.json());
    }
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
    for(const target of destinations.slice(1)){
      await page.goto(origin+"/"+target.slug+"/overview/setup");
      await upload();
      await button("Create · "+dataset).click();
      await button("Create · "+metric).click();
      await expect(page.getByText(/Applied here/)).toContainText(metric);
      await expect(page.getByText(/Same definition, different local version/)).toBeVisible();
    }
    const local=destinations[4];
    const path=root+"/"+local.id+"/datasets";
    const [feed]=await (await fetch(path,{headers})).json();
    const update=await fetch(path+"/"+feed.id+"/schema-versions",{method:"POST",
      headers:{...headers,"if-match":String(feed.revision)},
      body:JSON.stringify({key:"local_note",name:"Local note",type:"text",keyPart:false,required:false})});
    expect(update.status).toBe(200);
    await page.reload();
    await upload();
    await expect(page.getByText(/Resolve the local schema/).first()).toBeVisible();
    await expect(button("Create · "+metric)).toHaveCount(0);
    for(const target of destinations){
      const base=root+"/"+target.id;
      const datasets=await (await fetch(base+"/datasets",{headers})).json();
      expect(datasets).toHaveLength(1);
      expect(datasets[0].version).toBe(target===local?2:1);
      expect(await (await fetch(base+"/metrics",{headers})).json()).toHaveLength(1);
      expect(await (await fetch(base+"/dashboards",{headers})).json()).toHaveLength(0);
    }
    await page.goto(origin+"/destination/overview/setup");
    await upload();
    await expect(page.getByText("Matched",{exact:false}).first()).toBeVisible();
    await page.setViewportSize({width:360,height:800});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await button("Map layout to local metrics").press("Enter");
    await expect(page.getByRole("heading",{name:"Map a template"})).toBeVisible();
  });
});
