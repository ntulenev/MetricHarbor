import {test, expect} from "@playwright/test";
import {readFileSync} from "node:fs";
import {randomUUID as uid} from "node:crypto";
import {isolated} from "../../build/isolated.mjs";

test("one page generation survives a concurrent delivery and a bad prepared chart stays local",async({page})=>{
  await isolated(async({origin,sql,token})=>{
    sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
    const owner=await token("owner");
    async function api(url,body,revision){
      const response=await fetch(origin+"/api/v1/projects"+url,{
        method:url.endsWith("/draft")?"PUT":body?"POST":"GET",
        headers:{authorization:"Bearer "+owner,"content-type":"application/json",
          ...(revision?{"If-Match":'"'+revision+'"'}:{})},
        body:JSON.stringify(body)
      });
      const text=await response.text();
      const result=text?JSON.parse(text):response.status;
      expect(response.ok,JSON.stringify(result)).toBe(true);
      return result;
    }
    const project=(await api("")).find(p=>p.name==="Engineering");
    const path="/"+project.id;
    const [source]=await api(path+"/datasets");
    const metric=(await api(path+"/metrics")).find(m=>m.key==="volume");
    const [existing]=await api(path+"/dashboards");
    const name="Infrastructure";
    const board=await api(path+"/dashboards",{name});
    const route=path+"/dashboards/"+board.id;
    const widgets=Array.from({length:17},(_,i)=>({id:uid(),title:"Releases "+(i+1),
      type:"kpi",metricId:metric.id,metricVersion:1,interval:"total",
      layout:{x:i%3*4,y:Math.floor(i/3)*3,width:4,height:3}}));
    await api(route+"/draft",{name,from:"2028-02-29",to:"2028-03-01",
      pages:[{id:uid(),name:"Overview",sections:[{id:uid(),name:"Totals",widgets}]}]},1);
    await api(route+"/publish",{},2);
    await page.goto(origin);
    for(const name of ["Sign in","reader"])await page.getByRole("link",{name,exact:true}).click();
    await expect(page.getByRole("link",{name:"Engineering"})).toBeVisible();
    const gate=Promise.withResolvers();
    const reads=[];
    await page.route("**/pages/*/series?*",async route=>{
      const offset=Number(new URL(route.request().url()).searchParams.get("start"));
      if(offset)await gate.promise;
      const response=await route.fetch();
      const data=await response.json();
      const first=Object.values(data)[0];
      if(!reads.length){
        await api(path+"/datasets/"+source.id+"/imports",{batchId:uid(),schemaVersion:1,
          rows:[{observedAt:"2028-02-29T09:00:00Z",team:"Platform",service:"Gateway",count:2,p75:7}]});
        gate.resolve();
      }
      reads.push(first);
      await route.fulfill({response});
    });
    await page.goto(origin+"/#"+project.id+"/overview/"+board.id);
    await expect(page.locator(".kpi")).toHaveCount(17);
    expect(reads.length).toBe(4);
    expect(reads[0].generation).not.toBe(reads[1].generation);
    expect(reads[0].points[0].value+2).toBe(reads[1].points[0].value);
    expect(await page.locator(".kpi").allTextContents()).toEqual(
      Array(17).fill(await page.locator(".kpi").first().textContent()));
    await expect(page.locator(".kpi").first()).toContainText(String(reads[1].points[0].value));
    await page.unrouteAll({behavior:"wait"});
    await page.goto(origin+"/#"+project.id+"/overview/"+existing.id+"/"+existing.design.pages[1].id);
    await expect(page.getByText(/A prepared metric needs/)).toHaveCount(1);
    await expect(page.locator(".table-values tbody tr")).toHaveCount(3);
  });
});
