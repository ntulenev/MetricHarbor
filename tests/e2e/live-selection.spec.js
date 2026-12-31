import {test,expect} from "@playwright/test";
import {readFileSync} from "node:fs";
import {isolated} from "../../build/isolated.mjs";

test("saved defaults cannot widen on server failure or after Back across a publication",async({page})=>{
  await isolated(async({origin,sql,token})=>{
    sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
    const api=async(path,body,revision,method="GET",user="owner")=>{
      const response=await fetch(origin+"/api/v1/projects"+path,{method,headers:{
        authorization:"Bearer "+await token(user),"content-type":"application/json",
        ...(revision?{"if-match":String(revision)}:{})},body:JSON.stringify(body)});
      expect(response.ok,path+" "+response.status).toBe(true);
      return response.json();
    };
    const project=(await api("")).find(p=>p.slug==="online-store");
    const base="/"+project.id,boards=base+"/dashboards";
    const [board]=await api(boards);
    const first=board.design.pages[0];
    const field=first.sections.flatMap(s=>s.widgets).find(w=>w.filterField).filterField;
    await api(base+"/views",{dashboard:board.id,page:first.id,publication:board.revision,
      name:"Northern orders",default:true,team:false,selection:{period:"fixed",from:"2028-02-29",
        to:"2028-03-01",filters:[{field,values:["north"]}]}},null,"POST","reader");
    const link=name=>page.getByRole("link",{name,exact:true});
    const button=name=>page.getByRole("button",{name,exact:true});
    await page.goto(origin);
    await link("Sign in").click();
    await link("reader").click();
    await link("Online Store").click();
    const viewReads=[];
    page.on("request",r=>{if(r.url().includes("/views?dashboard="))viewReads.push(new URL(r.url()));});
    const queries=[];
    page.on("request",r=>{if(r.url().includes("/series?"))queries.push(r.url());});
    await page.route("**/views?dashboard=*",r=>r.fulfill({status:503,json:{code:"unavailable"}}),{times:1});
    await link("Sales overview").click();
    await expect(button("Retry")).toBeVisible();
    await expect(page.locator(".widget-body")).toHaveCount(0);
    expect(queries).toHaveLength(0);
    await button("Retry").click();
    await expect(page.locator(".kpi").first()).toContainText("20");
    expect(queries.every(url=>url.includes("north"))).toBe(true);
    expect(viewReads.map(url=>url.searchParams.get("defaultsOnly"))).toEqual(["true","true"]);
    await page.locator("details.live-views summary").click();
    await expect(page.getByText("Northern orders",{exact:true})).toBeVisible();
    expect(viewReads.map(url=>url.searchParams.get("defaultsOnly"))).toEqual(["true","true",null]);
    await link("Metrics").click();
    const path=boards+"/"+board.id;
    const draft=await api(path+"/draft");
    for(const section of draft.design.pages[0].sections)
      for(const widget of section.widgets)widget.filterField=null;
    const saved=await api(path+"/draft",draft.design,draft.revision,"PUT");
    await api(path+"/publish",{},saved.revision,"POST");
    await page.goBack();
    const paused=page.getByRole("heading",{name:"Default view needs review"});
    await expect(paused).toBeVisible();
    await page.reload();
    await expect(paused).toBeVisible();
    await expect(page.locator(".widget-body,.report-download")).toHaveCount(0);
    await button("Open published defaults").click();
    await expect(page.locator(".kpi").first()).toContainText("335");
  });
});
