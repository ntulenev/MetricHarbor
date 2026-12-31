import {test,expect} from "@playwright/test";
import {isolated} from "../../build/isolated.mjs";
import {readFileSync} from "node:fs";

test("metric discovery limits versions, owner search and publication links to the audience",async({page})=>{
  await isolated(async({origin,sql,token})=>{
    sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
    const base=origin+"/api/v1/projects";
    const auth={authorization:"Bearer "+await token("owner"),"content-type":"application/json"};
    const read=async(url,options={})=>{
      const response=await fetch(url,{headers:auth,...options});
      expect(response.status,url).toBe(200);
      return response.json();
    };
    const project=(await read(base)).find(p=>p.slug==="online-store");
    const path=base+"/"+project.id;
    const metric=await read(path+"/metrics/volume");
    const data={...metric,category:"Fulfilment",datasetId:metric.schema.id,owner:"Catalog reviewer",
      name:"Unreleased quantity"};
    await read(path+"/metrics/volume",{method:"PATCH",headers:{...auth,"if-match":"1"},body:JSON.stringify(data)});
    const discovery=path+"/metric-discovery?search=";
    const matches=await read(discovery+"volume");
    expect(matches.map(m=>m.key)).toEqual(["average","volume","volume"]);
    const results=matches.filter(m=>m.key==="volume");
    expect(results.map(m=>m.version)).toEqual([2,1]);
    expect(results[1].publications[0].name).toBe("Sales overview");
    expect(results[1].current).toBe(2);
    expect(results[0].publications).toEqual([]);
    expect((await read(discovery+"reviewer"))[0].category).toBe("Fulfilment");
    expect((await read(discovery+"volume&cursor=2&limit=1"))[0].version).toBe(1);
    const [board]=await read(path+"/dashboards");
    const shared=await read(path+"/public-approvals",{method:"PUT",
      headers:{...auth,"if-match":String(project.revision)},
      body:JSON.stringify({publications:[{dashboard:board.id,revision:board.revision}]})});
    const publicRoot=origin+"/public/v2/projects/"+shared.publicAddress;
    expect((await fetch(publicRoot+"/metric-discovery?search=volume")).status).toBe(404);
    const catalog=await read(publicRoot+"/metrics?dashboard="+board.id,{headers:{}});
    const published=catalog.find(m=>m.key==="volume");
    expect(published.version).toBe(1);
    expect(published).not.toHaveProperty("owner");
    expect(published.schema).not.toHaveProperty("id");
    expect(catalog.some(m=>m.version===2)).toBe(false);
    await page.goto(origin);
    for(const name of ["Sign in","owner","Online Store","Metrics"])
      await page.getByRole("link",{name,exact:true}).click();
    const search=page.getByLabel("Search metrics");
    await expect(search).toHaveAccessibleDescription("Name, code, category or owner");
    for(const width of [375,320]){
      await page.setViewportSize({width,height:844});
      await expect(search).toBeVisible();
      const bounds=await search.boundingBox();
      const form=page.locator(".discovery");
      expect(bounds.width).toBeGreaterThanOrEqual((await form.boundingBox()).width-1);
      expect((await form.locator("[role=status]").boundingBox()).y).toBeGreaterThan(bounds.y+bounds.height);
      expect(await form.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    }
    await search.fill("fulFILment");
    await search.press("Enter");
    await expect(page.locator(".discovery [role=status]")).toContainText("1 visible");
    await expect(page.locator("tbody")).toContainText("Unreleased quantity");
    await page.getByRole("button",{name:"Clear search"}).click();
    const row=page.locator("tr").filter({hasText:"Latest visible v2"});
    await row.locator("summary").click();
    await expect(row).toContainText("Last delivery");
    await expect(row).toContainText("Store (text)");
    await page.setViewportSize({width:390,height:844});
    const summary=row.locator(".metric-summary");
    await expect(summary).toBeVisible();
    expect(await summary.evaluate(el=>el.clientWidth>150&&el.querySelector("strong").getClientRects().length===1)).toBe(true);
    await row.getByRole("link",{name:"Sales overview"}).click();
    await expect(page.locator(".kpi").first()).toContainText("335");
  });
});
