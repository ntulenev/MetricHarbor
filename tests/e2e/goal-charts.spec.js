import {test,expect} from "@playwright/test";
import {readFileSync} from "node:fs";
import {isolated} from "../../build/isolated.mjs";

test("a goal follows the opted-in publication on both renderers and in public values",async({page})=>{
  await isolated(async({origin,sql,token})=>{
    sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
    const auth={authorization:"Bearer "+await token("owner"),"content-type":"application/json"};
    const api=async(path,body,revision,method="GET")=>{
      const response=await fetch(origin+"/api/v1/projects"+path,{method,headers:{...auth,
        ...(revision?{"if-match":String(revision)}:{})},body:JSON.stringify(body)});
      expect(response.ok,path+" "+response.status).toBe(true);
      return response.json();
    };
    const project=(await api("")).find(p=>p.slug==="online-store");
    const base="/"+project.id;
    const metric=await api(base+"/metrics/volume");
    const revision=await api(base+"/metrics/volume",{
      key:metric.key,name:metric.name,description:"Private context",owner:"Editor",
      datasetId:metric.schema.id,aggregation:metric.aggregation,valueField:metric.valueField,
      precision:metric.precision,unit:metric.unit,dimensions:metric.dimensions,
      goal:{direction:"atLeast",target:"24"}
    },metric.version,"PATCH");
    const [board]=await api(base+"/dashboards");
    const path=base+"/dashboards/"+board.id;
    const draft=await api(path+"/draft");
    const widgets=draft.design.pages[0].sections.flatMap(s=>s.widgets);
    const charts=widgets.filter(w=>["line","bar"].includes(w.type));
    expect(charts).toHaveLength(2);
    for(const chart of charts){
      chart.metricVersion=revision.version;
      chart.showGoal=true;
    }
    const saved=await api(path+"/draft",draft.design,draft.revision,"PUT");
    const live=await api(path);
    expect(live.design.pages[0].sections.flatMap(s=>s.widgets).some(w=>w.showGoal)).toBe(false);
    const current=await api(path+"/publish",{},saved.revision,"POST");
    const shared=await api(base+"/public-approvals",{publications:[{dashboard:board.id,
      revision:current.revision}]},project.revision,"PUT");
    const publicRoot=origin+"/public/v2/projects/"+shared.publicAddress;
    const catalog=await (await fetch(publicRoot+"/metrics?dashboard="+board.id)).json();
    expect(catalog.some(m=>m.goal||m.owner||m.description)).toBe(false);
    await page.goto(origin+"/?view=public#"+shared.publicAddress+"/overview/"+board.id);
    await expect(page.locator(".goal-sample")).toHaveCount(2);
    await expect(page.locator(".plot .target-rule")).toHaveCount(1);
    const line=page.locator(".plot").first();
    const bar=page.locator(".plot").last();
    await expect(bar.locator('path[stroke-dasharray="10,3,2,3"]')).toHaveCount(1);
    for(const width of [1440,390]){
      await page.setViewportSize({width,height:970});
      for(const chart of [line,bar]){
        await chart.press("Home");
        const body=chart.locator("..");
        const tip=body.locator(".chart-reading");
        await expect.poll(()=>body.evaluate(el=>{
          const label=el.querySelector(".goal-line").getBoundingClientRect();
          const canvas=el.querySelector(".plot").getBoundingClientRect();
          return label.top>=canvas.bottom&&label.right<=el.getBoundingClientRect().right+1;
        })).toBe(true);
        await expect(tip).toContainText("Target ≥ 24 orders");
        await expect(tip).toContainText("Gap");
        await expect(tip).toContainText(chart===line?"Missed":"Met");
        await chart.press("Escape");
        await body.locator("summary").click();
        await expect(body.locator("thead")).toContainText("Actual − target");
        await expect(body.locator("tbody tr").first()).toContainText(chart===line?"Missed":"Met");
        await body.locator("summary").click();
      }
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    }
    await page.setViewportSize({width:1440,height:1000});
    await line.hover();
    await expect(page.locator(".chart-reading").first()).toContainText("Gap");
    await line.click();
    await expect(line.locator("..").locator(".chart-reading.docked:visible")).toContainText("Target");
    await line.press("Escape");
    await page.emulateMedia({forcedColors:"active"});
    await line.press("End");
    await expect(page.locator(".chart-reading").first()).toContainText("Missed");
  });
});
