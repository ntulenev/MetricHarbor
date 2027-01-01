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

  const rows=[];
  for(let i=0;i<60;i++){
    const date=new Date(Date.UTC(2028,1,1+i,12));
    if([0,6].includes(date.getUTCDay()))continue;
    for(const area of ["Central","West"]) rows.push({area,observedAt:date.toISOString(),amount:area==="Central"?10:3});
  }
  await send("/datasets/"+source.id+"/imports","POST",{batchId:randomUUID(),schemaVersion:1,mode:"upsert",rows});
  const metric=await send("/metrics","POST",{key:"shipment_volume",name:"Handled shipments",owner:"Editor",
    description:"",datasetId:source.id,valueField:"amount",dimensions:["area"],precision:0,unit:"shipments",
    aggregation:"sum",goal:{direction:"atLeast",target:"220"}});
  const board=await send("/dashboards","POST",{name:"Reports"});
  const route="/dashboards/"+board.id;
  const widget={metricId:metric.id,metricVersion:1,filterField:source.fields[0].id};
  const pageId=randomUUID();
  const pages=[{id:pageId,name:"Weekly review",sections:[{id:randomUUID(),name:"Delivery",
    widgets:[{...widget,id:randomUUID(),type:"kpi",interval:"total",title:"Handled shipments",showGoal:true,layout:{x:0,y:0,width:4,height:5}},
    {...widget,id:randomUUID(),type:"line",interval:"day",title:"Daily shipments",analysis:{weekdays:[1,2,3,4,5]},layout:{x:4,y:0,width:8,height:5}}
    ]}]}];
  await send(route+"/draft","PUT",{name:"Reports",pages,from:"2028-03-01",to:"2028-04-01"},1);
  await send(route+"/publish?audienceRevision="+project.revision,"POST",{},2);
  const capture=async (month,area="Central",prev="")=>{
    const path="/editions/"+randomUUID();
    const draft=await send(path+"?dashboard="+board.id+"&page="+pageId+"&publication=3&from=2028-0"+month+
      "-01&to=2028-0"+(month+1)+"-01&filter."+source.fields[0].id+"="+area+(prev?"&previous="+prev:""),"POST",{});
    return await send(path+"/publish","POST",draft.incomplete?{reason:"Synthetic gap"}:{},draft.revision);
  }

  return {send,capture,route,project,pages};
}

test("a reader sees only the latest eligible editions during a concurrent review",async({page})=>{
  await isolated(async host=>{
    const {capture,send,route,pages,project}=await populate(host);
    const feb=await capture(2),march=await capture(3);
    const west=await capture(3,"West");
    const url=host.origin+"/online-store/overview/reports/"+march.id;
    const link=name=>page.getByRole("link",{name,exact:true});
    const dialog=page.getByRole("dialog");
    const button=name=>dialog.getByRole("button",{name,exact:true});
    const picker=dialog.getByLabel("Baseline edition");
    await page.goto(host.origin);
    await link("Sign in").click();
    await link("reader").click();
    await link("Online Store").click();
    await page.locator("nav").getByRole("link",{name:"Reports",exact:true}).click();
    const card=entry=>page.locator('a[data-report="'+entry.id+'"]');
    await expect(card(west)).toHaveAccessibleName(/Area = West/);
    await expect(card(march)).toHaveAccessibleName(/Area = Central/);
    await page.getByLabel("Find a report").fill("West");
    await page.getByRole("button",{name:"Search",exact:true}).click();
    await expect(page.locator(".library-list li")).toHaveCount(1);
    await expect(card(west)).toBeVisible();
    await page.goto(url);
    await button("Compare editions").click();
    await expect(button("Use previous period")).toBeVisible();

    const correction=await capture(2,"Central",feb.id);
    await button("Use previous period").click();
    await expect(dialog).toContainText("Multiple editions");
    await expect(dialog.locator(".change-summary")).toHaveCount(0);
    await expect(button("Use previous period")).toHaveCount(0);
    await picker.selectOption(correction.id);
    await expect(dialog.locator(".change-summary")).toContainText("Target reached");

    await expect(dialog.locator(".edition-picker p").first()).toContainText(correction.id.slice(0,8));
    const daily=dialog.locator(".edition-reading").filter({hasText:"Daily shipments"});
    await expect(daily).toContainText("0 of 17 rows differ");
    await expect(daily).toContainText("10 unpaired");
    await expect(dialog.locator(".change-summary")).toContainText("0 added");
    await expect(dialog.locator(".change-summary")).toContainText("0 missing");

    // Retain a valid manual alternative when a legacy snapshot has no definition.
    host.sql("update report_editions set definition=definition #- '{Readings,0,Calculation}' where id='"+feb.id+"'");
    await picker.selectOption(feb.id);
    await expect(dialog).toContainText("different calculations");
    await expect(picker.locator('option[value="'+feb.id+'"]')).toHaveCount(0);
    await picker.selectOption(correction.id);
    await expect(dialog.locator(".change-summary")).toBeVisible();
    await page.goto(url.replace(march.id,correction.id));
    await button("Compare with original").click();
    await expect(dialog).toContainText("cannot be verified");
    await expect(dialog.locator(".change-summary")).toHaveCount(0);
    await button("Open original edition").click();
    await button("Exact values").click();
    await expect(dialog).toContainText("Calculation unavailable");
    await page.goto(url);
    const withdraw=entry=>send("/editions/"+entry.id+"/withdraw","POST",{},entry.revision);
    await button("Compare editions").click();
    await expect(dialog.locator(".edition-suggestion")).toBeVisible();
    await page.route("**/editions?dashboard=*",async request=>{
      await withdraw(correction);
      await request.continue();
    },{times:1});
    await picker.selectOption(correction.id);
    await expect(dialog).toContainText("no longer available");
    await expect(dialog.locator(".change-summary")).toHaveCount(0);
    await page.reload();
    await button("Compare editions").click();
    await button("Use previous period").click();
    await expect(dialog).toContainText("different calculations");
    await expect(button("Use previous period")).toHaveCount(0);
    await expect(picker).toHaveCount(0);

    // Both exports must refuse a different capture even at the same revision.
    for(const action of ["Download reviewed CSV","Print / Save PDF"]){
      await page.reload();
      await expect(button(action)).toBeVisible();
      await page.route("**/editions/"+march.id,async route=>{
        const response=await route.fetch();
        await route.fulfill({response,json:{...await response.json(),capturedAt:"2028-04-04T00:00:00Z"}});
      },{times:1});
      await button(action).click();
      await expect(dialog).toContainText("Report unavailable");
      await expect(page.locator(".edition-paper,.edition-grid,.edition-export")).toHaveCount(0);
    }

    // A cached selected capture must still detect a fresh publication.
    await page.reload();
    await expect(button("Compare with live")).toBeEnabled();
    await send(route+"/draft","PUT",{name:"Current operations",pages,from:"2028-03-01",to:"2028-04-01"},3);
    await send(route+"/publish?audienceRevision="+project.revision,"POST",{},4);
    await button("Compare editions").click();
    await expect(dialog).toContainText("Publication changed");
    await expect(button("Compare with live")).toBeDisabled();

    // Advance the actual server state between the authorized detail and its history.
    await page.route("**/editions?dashboard=*",async route=>{
      await withdraw(march);
      await route.continue();
    },{times:1});
    await page.reload();
    await expect(dialog).toContainText("Report unavailable");
    await expect(dialog.locator(".edition-grid,.edition-reading,.edition-export")).toHaveCount(0);
  });
});
