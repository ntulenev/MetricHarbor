import {test,expect} from "@playwright/test";
import {randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
import {isolated} from "../../build/isolated.mjs";

async function populate({origin,sql,token}){
  sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
  const owner=await token("owner");
  let base=origin+"/api/v1/projects";
  async function send(path,method="GET",input,revision){
    const res=await fetch(base+path,{method,headers:{authorization:"Bearer "+owner,
      "content-type":"application/json",...(revision?{"if-match":'"'+revision+'"'}:{})},
      body:JSON.stringify(input)});
    const result=await res.json();
    expect(res.ok,path+" · "+result.code).toBeTruthy();
    return result;
  }
  const project=(await send("")).find(p=>p.slug==="online-store");
  base+="/"+project.id;
  const source=await send("/datasets","POST",{key:"deliveries_review",name:"Shipment ledger",grain:"instant",
    timeZone:"UTC",fields:[{key:"area",name:"Area",type:"text",required:true,keyPart:true},
    {key:"amount",name:"Amount",type:"number",required:true,keyPart:false}]});
  const names=["Fulfilment","Inventory","Dispatch","Returns","Delivery","Packaging","Quality","Service"];
  const months=["2028-01-01","2028-02-01","2028-03-01","2028-04-01"];
  await send("/datasets/"+source.id+"/imports","POST",{batchId:randomUUID(),schemaVersion:1,mode:"upsert",
    rows:months.slice(0,3).flatMap((date,i)=>names.map((area,j)=>({
      observedAt:date+"T12:00:00Z",area,amount:20+i*10+j})))});
  const metric=await send("/metrics","POST",{key:"shipment_volume",name:"Handled shipments",owner:"Editor",
    description:"",datasetId:source.id,valueField:"amount",dimensions:["area"],precision:0,unit:"shipments",
    aggregation:"sum",goal:{direction:"atLeast",target:"35"}});
  const board=await send("/dashboards","POST",{name:"Operations review"});
  const route="/dashboards/"+board.id;
  const pages=names.map(name=>({id:randomUUID(),name,sections:[{id:randomUUID(),name:"Monthly totals",
    widgets:[{id:randomUUID(),type:"kpi",interval:"total",metricId:metric.id,metricVersion:1,
      title:"Handled shipments",showGoal:true,layout:{x:0,y:0,width:4,height:4},filterField:source.fields[0].id}]}]}));
  await send(route+"/draft","PUT",{name:"Operations review",pages,from:months[0],to:months[1]},1);
  await send(route+"/publish?audienceRevision="+project.revision,"POST",{},2);
  for(const [index,from] of months.slice(0,3).entries()){
    for(const page of pages){
      const path="/editions/"+randomUUID();
      const draft=await send(path+"?dashboard="+board.id+"&page="+page.id+"&publication=3&from="+from+
        "&to="+months[index+1]+"&filter."+source.fields[0].id+"="+page.name,"POST",{});
      expect(draft.incomplete).toBe(false);
      await send(path+"/publish","POST",{},draft.revision);
    }
  }
}

test("follow-ups stay usable by keyboard on desktop and narrow screens",async({page})=>{
  await isolated(async host=>{
    await populate(host);
    const errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    const link=name=>page.getByRole("link",{name,exact:true});
    const button=name=>page.getByRole("button",{name,exact:true});
    const dialog=page.getByRole("dialog",{name:"Report follow-ups",exact:true});
    const field=name=>name==="Due date"?dialog.getByLabel(name,{exact:true}):
      dialog.getByRole(name==="Decision"?"textbox":"combobox",{name,exact:true});
    async function reach(target){
      await expect(target).toBeVisible();
      for(let step=0;step<120;step++){
        if(await target.evaluate(el=>document.activeElement===el))return;
        await page.keyboard.press("Tab");
      }
      throw Error("Cannot reach "+target+" with Tab");
    }
    async function activate(target){
      await reach(target);
      await page.keyboard.press("Enter");
    }
    async function fits(name){
      await expect(dialog).toBeVisible();
      expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth&&
        document.documentElement.scrollWidth<=innerWidth&&el.getBoundingClientRect().right<=innerWidth)).toBe(true);
      await page.screenshot({path:"src/Host.Tests/bin/TestRuns/follow-"+name+".png"});
    }
    await page.goto(host.origin);
    for(const name of ["Sign in","owner","Online Store","Reports"])await activate(link(name));
    await activate(button("Follow-ups"));
    await reach(field("Report edition"));
    await page.keyboard.press("ArrowDown");
    await activate(button("Apply"));
    await activate(button("Record decision"));
    await reach(field("Captured row"));
    await page.keyboard.press("ArrowDown");
    await expect(dialog.locator(".follow-selection")).toContainText("shipments");
    await reach(field("Decision"));
    await page.keyboard.type("Review the shipment count before dispatch.");
    await fits("compose");
    await activate(button("Save decision"));
    await expect(dialog.locator(".follow-reading")).toContainText("shipments");
    await page.setViewportSize({width:360,height:800});
    await fits("reading");
    await reach(field("Owner"));
    await page.keyboard.press("ArrowDown");
    await reach(field("Due date"));
    await field("Due date").fill("2028-04-04");
    await activate(button("Assign"));
    await expect(dialog.locator(".follow-item")).toContainText("Due 2028-04-04");
    await activate(button("Close follow-up"));
    await activate(button("Reopen"));
    await expect(dialog.locator(".follow-history li")).toHaveCount(4);
    await activate(button("Back to follow-ups"));
    await expect(dialog.locator(".follow-item")).toContainText("Review the shipment count");
    await page.setViewportSize({width:320,height:740});
    await expect(dialog.locator(".follow-selection")).toContainText("Applied edition");
    await fits("queue");
    await activate(button("Open reading"));
    await expect(dialog.locator(".follow-history li")).toHaveCount(4);
    await page.keyboard.press("Escape");
    await expect(button("Follow-ups")).toBeFocused();
    await page.setViewportSize({width:1280,height:800});
    await activate(page.locator(".library-list a").first());
    const edition=page.getByRole("dialog",{name:"Report editions"});
    const nested=edition.getByRole("button",{name:"Follow-ups"});
    await activate(nested);
    await expect(button("Record decision")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(nested).toBeFocused();
    expect(errors).toEqual([]);
  });
});

test("a reader finds reports across eight pages and returns from signed-in links",async({page})=>{
  await isolated(async host=>{
    await populate(host);
    const calls=[],errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    page.on("request",request=>{
      if(request.url().includes("/editions"))calls.push(request.url());
    });
    const link=name=>page.getByRole("link",{name,exact:true});
    const button=name=>page.getByRole("button",{name,exact:true});
    await page.goto(host.origin);
    await link("Sign in").click();
    await link("reader").click();
    await link("Online Store").click();
    await link("Reports").click();
    const results=page.locator(".library-list a");
    await expect(results).toHaveCount(20);
    expect(calls).toHaveLength(1);
    await expect(button("Follow-ups")).toHaveCount(0);
    expect(calls[0]).toContain("catalog?");
    await button("Next").click();
    await expect(results).toHaveCount(4);
    await button("Previous").click();
    await expect(results).toHaveCount(20);
    await page.getByText("More filters",{exact:true}).click();
    await expect(page.getByLabel("Status",{exact:true})).toHaveCount(0);
    await page.getByLabel("Dashboard",{exact:true}).selectOption({label:"Operations review"});
    await expect(page.getByLabel("Page",{exact:true}).locator("option")).toHaveCount(9);
    await page.getByLabel("Page",{exact:true}).selectOption({label:"Fulfilment"});
    await button("Apply filters").click();
    await expect(results).toHaveCount(3);
    await button("Reset").click();
    await expect(results).toHaveCount(20);
    await page.getByLabel("Find a report").fill("operations");
    await page.getByLabel("From",{exact:true}).fill("2028-03-01");
    await page.getByLabel("Until (exclusive)",{exact:true}).fill("2028-04-01");
    await button("Search").click();
    await expect(results).toHaveCount(8);
    expect(calls.every(path=>path.includes("catalog?"))).toBe(true);
    const scratch="src/Host.Tests/bin/TestRuns/";
    const fits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
      [...document.querySelectorAll(".edition-dialog,.report-library")].every(el=>el.scrollWidth<=el.clientWidth));
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.mouse.move(2,2);
    await page.screenshot({path:scratch+"report-library.png"});
    await button("Toggle theme").click();
    await page.setViewportSize({width:375,height:844});
    await page.getByText("More filters",{exact:true}).click();
    expect(await fits()).toBe(true);
    await page.getByText("More filters",{exact:true}).click();
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({path:scratch+"report-library-mobile.png"});
    const selected=page.getByRole("link",{name:/^Fulfilment · 2028-03-01 · Area = Fulfilment · published · /});
    await selected.focus();
    const top=await page.evaluate(()=>scrollY);
    await selected.press("Enter");
    const dialog=page.getByRole("dialog",{name:"Report editions"});
    await expect(dialog).toContainText("Handled shipments");
    const url=page.url();
    await button("Compare editions").click();
    await expect(dialog.locator(".edition-suggestion")).toContainText("2028-02-01 to 2028-03-01");
    await button("Use previous period").press("Enter");
    await expect(dialog).toContainText("Matching filters");
    await expect(dialog.locator(".edition-reading")).toContainText("1 of 1 row differs");
    const summary=dialog.locator(".change-summary");
    await expect(summary).toContainText("Target reached");
    await expect(summary).toContainText("+10 shipments");
    expect(await fits()).toBe(true);
    await summary.getByRole("button",{name:"Handled shipments"}).press("Enter");
    await expect(dialog.locator(".edition-reading tbody tr").first()).toBeFocused();
    expect(calls.every(path=>!path.includes("live=true"))).toBe(true);
    const reads=calls.filter(path=>/\/editions\/[0-9a-f-]{36}$/.test(path));
    expect(reads).toHaveLength(2);
    expect(new Set(reads).size).toBe(2);
    expect(calls.filter(path=>path.includes("/editions?dashboard="))).toHaveLength(3);
    expect(url).toMatch(/overview\/reports\/[0-9a-f-]{36}$/);
    await button("Close").click();
    await expect(results).toHaveCount(8);
    await expect(selected).toBeFocused();
    expect(await page.evaluate(()=>scrollY)).toBe(top);
    await expect(page.getByLabel("Find a report")).toHaveValue("operations");
    await selected.click();
    await button("All editions").click();
    await expect(dialog.getByRole("searchbox")).toBeVisible();
    await expect(page).toHaveURL(/overview\/reports\/history~/);
    await page.reload();
    await expect(dialog.getByRole("searchbox")).toBeVisible();
    await page.goBack();
    await expect(selected).toBeFocused();
    await page.goForward();
    await expect(dialog.getByRole("searchbox")).toBeVisible();
    await button("Close").click();
    await expect(selected).toBeFocused();
    await expect(page.getByLabel("Find a report")).toHaveValue("operations");
    await page.setViewportSize({width:1440,height:1080});
    await page.goto(url);
    await expect(dialog).toContainText("Handled shipments");
    await button("Compare editions").click();
    await button("Use previous period").click();
    await expect(summary).toContainText("Target reached");
    await dialog.evaluate(el=>el.scrollTop=0);
    await page.mouse.move(2,2);
    await page.screenshot({path:scratch+"report-summary.png"});
    await page.evaluate(()=>{window.print=()=>window.dispatchEvent(new Event("beforeprint"));});
    await button("Print / Save PDF").click();
    await expect(page.locator(".edition-paper .change-summary")).toContainText("Target reached");
    await expect(page.locator(".edition-paper .change-summary")).toContainText("+10 shipments");
    await page.evaluate(()=>window.dispatchEvent(new Event("afterprint")));
    await button("Close").click();
    await expect(results).toHaveCount(20);
    host.sql("update report_editions set expires_at=now()-interval '1 minute' where id='"+url.split("/").pop()+"'");
    await page.goto(url);
    await expect(page.getByRole("alert").filter({hasText:"expired"})).toBeVisible();
    await button("Back to reports").click();
    await expect(page.locator(".library-total")).toContainText("23 reports");
    const picked=await results.first().getAttribute("data-report");
    await page.route("**/editions/"+picked,r=>r.fulfill({status:503,json:{code:"unavailable"}}),{times:1});
    await results.first().click();
    await button("Retry report").click();
    await expect(button("Compare editions")).toBeVisible();
    await expect(page.locator(".edition-dialog")).toHaveAttribute("data-edition",picked);
    await button("Close").click();
    await expect(results).toHaveCount(20);
    host.sql("update report_editions set expires_at=now() where id='"+picked+"'");
    await button("Next").click();
    await expect(page.getByText(/Reports changed/)).toBeVisible();
    await expect(page.locator(".library-total")).toContainText("22 reports");
    await expect(button("Previous")).toBeDisabled();
    await expect(results).toHaveCount(20);
    await button("Next").click();
    await expect(results).toHaveCount(2);
    expect(errors).toEqual([]);
  });
});
