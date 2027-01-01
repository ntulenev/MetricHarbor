import {test,expect} from "@playwright/test";
import {build} from "esbuild";
import {readFileSync} from "node:fs";
import {isolated} from "../../build/isolated.mjs";

test("printing keeps both daily trends, exact rate inputs and only one active sheet",async({page})=>{
  const assets=await build({
    stdin:{contents:'export {printReport} from "./client/edition-print.js";',resolveDir:process.cwd()},
    bundle:true,format:"iife",globalName:"paper",write:false,outfile:"synthetic.js"
  });
  const script=assets.outputFiles.find(file=>file.path.endsWith(".js"));
  await page.addScriptTag({content:script.text});
  await page.evaluate(()=>{
    window.print=()=>{};
    const sample=(id,amount,days)=>({id,status:"published",title:"Daily sample",publication:1,
      capturedAt:"2028-03-01T00:00:00Z",selection:{from:"2028-02-28",to:"2028-03-01"},
      readings:[{widget:"retries",title:"Retry rate",calculation:{aggregation:"ratioOfSums"},
        grouped:false,data:{unit:"%",version:1,precision:2,interval:"total",timeZone:"UTC",
          from:"2028-02-28",to:"2028-03-01",lastImportedAt:"2028-02-29T00:00:00Z",
          points:[{date:null,exactValue:amount,rate:{numerator:amount,denominator:"100",excluded:1}}],
          sparkline:days.map((value,i)=>({date:"2028-02-"+(28+i),exactValue:value}))}}]});
    const before=sample("first","15",["15.25",null]),after=sample("second","17",["17.375","0"]);
    const controller=new AbortController();
    window.paper.printReport(before,undefined,controller.signal);
    window.paper.printReport(after,before,controller.signal);
  });
  const sheet=page.locator(".edition-paper");
  expect(await sheet.count()).toBe(1);
  await expect(sheet.locator(".paper-trend")).toHaveCount(2);
  await expect(sheet.locator(".change-counts")).toContainText("1 changed");
  await expect(sheet).toContainText("+2 percentage points");
  for(const field of ["15 / 100","17 / 100","15.25","17.375","No value","2028-02-29"])
    await expect(sheet).toContainText(field);
  await page.evaluate(()=>window.dispatchEvent(new Event("afterprint")));
  await expect(sheet).toHaveCount(0);
});

test("print an entire approved report without dashboard controls and reject a stale export",async({page})=>{
  await isolated(async({origin,sql})=>{
    sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    const link=name=>page.getByRole("link",{name,exact:true});
    const report=page.getByRole("dialog",{name:"Report editions"});
    const button=name=>report.getByRole("button",{name,exact:true});
    const scratch="src/Host.Tests/bin/TestRuns/";
    await page.setViewportSize({width:1440,height:1180});
    await page.goto(origin);
    await link("Sign in").click();
    await link("owner").click();
    await link("Online Store").click();
    await link("Dashboards").click();
    await link("Sales overview").click();
    await page.getByRole("button",{name:"Report editions"}).click();
    await button("Prepare draft").click();
    const publish=button("Publish to project members");
    await expect(publish).toBeVisible();
    if(await report.getByRole("textbox").count())
      await report.getByRole("textbox").fill("Reviewed reporting gaps");
    await publish.click();
    await expect(button("Prepare corrected edition")).toBeVisible();
    await expect(report.locator(".plot").first().locator("canvas,svg").first()).toBeVisible();
    await expect(report.locator(".edition-grid [role=alert]")).toHaveCount(0);
    await report.evaluate(el=>{el.scrollTop=0;});
    await page.mouse.move(2,2);
    await page.screenshot({path:scratch+"edition-report.png"});
    const expected=Number(sql("select sum(jsonb_array_length(r->'Data'->'Points')) from report_editions, "+
      "jsonb_array_elements(definition->'Readings') r where status='published'"));
    expect(expected).toBeGreaterThan(0);
    // Keep the browser print tree mounted for headless Chromium's PDF API.
    await page.evaluate(()=>{window.print=()=>window.dispatchEvent(new Event("beforeprint"));});
    const sheet=page.locator(".edition-paper");
    await button("Print / Save PDF").click();
    await expect(sheet).toHaveCount(1);
    await expect(sheet.locator("tbody tr")).toHaveCount(expected);
    await expect(sheet.locator("input,button,dialog")).toHaveCount(0);
    await expect(sheet).toContainText("Sales overview");
    await page.emulateMedia({media:"print"});
    await expect(page.locator("#root")).toBeHidden();
    await expect(sheet).toBeVisible();
    const file=await page.pdf({format:"A4",path:scratch+"edition.pdf"});
    expect(file.subarray(0,5).toString()).toBe("%PDF-");
    await page.evaluate(()=>window.dispatchEvent(new Event("afterprint")));
    await page.emulateMedia({media:"screen"});
    await expect(sheet).toHaveCount(0);
    await expect(report).toBeVisible();
    const selected=sql("select id from report_editions where status='published'");
    await button("Close").click();
    await page.getByLabel("From",{exact:true}).fill("2027-10-01");
    await page.getByLabel("Until (exclusive)",{exact:true}).fill("2028-02-01");
    await page.getByRole("button",{name:"Apply filters",exact:true}).click();
    await page.getByRole("button",{name:"Report editions"}).click();
    await button("Prepare draft").click();
    await report.getByRole("textbox").fill("No deliveries in this earlier period");
    await publish.click();
    await expect(button("Prepare corrected edition")).toBeVisible();
    const earlier=sql("select id from report_editions where status='published' and id<>'"+selected+"'");
    await button("Older edition").click();
    await button("Compare editions").click();
    await report.getByLabel("Baseline edition").selectOption(earlier);
    await expect(report).toContainText("2027-10-01 → 2028-02-16");
    await expect(report).toContainText("unpaired · no matching period");
    await report.getByRole("button",{name:"Changes only",exact:true}).first().click();
    await expect(report.locator(".edition-reading").filter({hasText:"Daily orders"}).locator("tbody")).not.toContainText("Unpaired");
    await expect(report).toContainText("No deliveries in this earlier period");
    await expect(report.getByLabel("Baseline edition")).toHaveValue(earlier);
    await expect(report.locator("tbody tr").first()).toContainText("Added");
    await button("Print / Save PDF").click();
    await expect(sheet).toContainText("Edition comparison");
    expect(await sheet.locator("tbody tr").count()).toBeGreaterThan(100);
    await expect(sheet).toContainText("2028-01-31");
    await page.emulateMedia({media:"print"});
    const counts=sheet.locator(".change-links").filter({hasText:"Daily orders"});
    await expect(counts.locator("span")).toHaveCount(2);
    expect(await counts.innerText()).toMatch(/\d+ added\s+\d+ unpaired/);
    await page.emulateMedia({media:"screen"});
    await page.evaluate(()=>window.dispatchEvent(new Event("afterprint")));
    await button("As reviewed").click();
    sql("update report_editions set expires_at=now()-interval '1 minute'");
    await button("Print / Save PDF").click();
    await expect(report).toContainText("Report unavailable");
    await expect(sheet).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
