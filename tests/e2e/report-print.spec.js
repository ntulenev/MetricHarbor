import {test,expect} from "@playwright/test";
import {readFileSync} from "node:fs";
import {isolated} from "../../build/isolated.mjs";

test("print an entire approved report without dashboard controls and reject a stale export",async({page})=>{
  await isolated(async({origin,sql})=>{
    sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    const link=name=>page.getByRole("link",{name,exact:true});
    const report=page.getByRole("dialog",{name:"Report editions"});
    const button=name=>report.getByRole("button",{name,exact:true});
    const scratch="src/Host.Tests/bin/TestRuns/";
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
    sql("update report_editions set expires_at=now()-interval '1 minute'");
    await button("Print / Save PDF").click();
    await expect(report).toContainText("Report unavailable");
    await expect(sheet).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
