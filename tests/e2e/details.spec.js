import {test,expect} from "@playwright/test";
import {readFileSync} from "node:fs";
import {isolated} from "../../build/isolated.mjs";

test.use({hasTouch:true});

test("a weekly reading opens a compatible publication and Back restores the point",async({page})=>{
  await isolated(async({origin,sql,token})=>{
    sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
    const auth={authorization:"Bearer "+await token("owner"),"content-type":"application/json"};
    const api=async(path,body,revision,method="GET",ok=true)=>{
      const response=await fetch(origin+"/api/v1/projects"+path,{method,headers:{...auth,
        ...(revision?{"if-match":String(revision)}:{})},body:JSON.stringify(body)});
      expect(response.ok,path+" "+response.status).toBe(ok);
      return response.json();
    };
    const project=(await api("")).find(p=>p.slug==="online-store");
    const base="/"+project.id,boards=base+"/dashboards";
    const [source]=await api(boards);
    const target=await api(boards,{name:"Service detail"},null,"POST");
    const path=boards+"/"+target.id;
    const breakdown=structuredClone(source.design.pages[1]);
    const design={name:"Service detail",pages:[breakdown],start:breakdown.id};
    const save=await api(path+"/draft",design,target.revision,"PUT");
    const original=boards+"/"+source.id;
    const draft=await api(original+"/draft");
    const chart=draft.design.pages[0].sections[0].widgets.find(w=>w.type==="line");
    chart.interval="week";
    chart.detail={dashboard:target.id,page:breakdown.id};
    await api(original+"/draft",draft.design,draft.revision,"PUT",false);
    const live=await api(path+"/publish",{},save.revision,"POST");
    const saved=await api(original+"/draft",draft.design,draft.revision,"PUT");
    const updated=await api(original+"/publish",{},saved.revision,"POST");
    const approve=(second,revision)=>api(base+"/public-approvals",{publications:[updated,second]
      .map(board=>({dashboard:board.id,revision:board.revision}))},revision,"PUT");
    const shared=await approve(live,project.revision);
    const url=origin+"/?view=public#"+shared.publicAddress+"/overview/"+source.id;
    await page.setViewportSize({width:390,height:900});
    await page.goto(url);
    const plot=page.locator(".plot").first();
    await expect(plot.locator("svg")).toBeVisible();
    await plot.press("Home");
    await plot.press("Enter");
    const north=page.getByRole("button",{name:"Open details for north"}).first();
    await expect(north).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading",{name:"Service detail"})).toBeVisible();
    await expect(page.getByLabel("From",{exact:true})).toHaveValue("2028-02-16");
    await expect(page.getByLabel("Until (exclusive)")).toHaveValue("2028-02-21");
    await expect(page.getByLabel("Store",{exact:true})).toHaveValue("north");
    expect(page.url()).not.toContain("north");
    await expect(page.locator(".table-values tbody")).toBeVisible();
    await page.goBack();
    await expect(north).toBeVisible();
    await expect(page.locator(".chart-reading.pinned").first()).toContainText("partial");
    await plot.press("Escape");
    await plot.tap();
    await expect(north).toBeVisible();
    const replacement=structuredClone(breakdown);
    replacement.id=crypto.randomUUID();
    const update=await api(path+"/draft",{...design,pages:[replacement],start:replacement.id},live.revision,"PUT");
    const next=await api(path+"/publish?audienceRevision="+shared.revision,{},update.revision,"POST");
    const renewed=await approve(next,shared.revision);
    await north.tap();
    await expect(page.getByText("Page unavailable")).toBeVisible();
    await page.getByText("Back to source").click();
    await expect(north).toBeVisible();
    await api(base+"/anonymous-viewer",{enabled:false},renewed.revision,"PUT");
    await north.tap();
    await expect(page.getByText("Project unavailable")).toBeVisible();
    await expect(page.locator(".plot")).toHaveCount(0);
  });
});
