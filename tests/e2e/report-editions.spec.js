import {test,expect} from "@playwright/test";
import {readFileSync} from "node:fs";
import {isolated} from "../../build/isolated.mjs";

test("approve a mobile draft and read a correction after restart and expiry",async({page,browser})=>{
  await isolated(async({origin,sql,restart})=>{
    sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
    const viewer=await browser.newPage({viewport:{width:375,height:844},hasTouch:true});
    const link=(target,name)=>target.getByRole("link",{name,exact:true});
    const button=(target,name)=>target.getByRole("button",{name,exact:true});
    const login=async(target,name)=>{
      await target.goto(origin);
      await link(target,"Sign in").click();
      await link(target,name).click();
      await link(target,"Online Store").click();
    };
    try{
      await login(viewer,"reader");
      await button(viewer,"Report updates").click();
      await button(viewer,"Subscribe to reports").click();
      await expect(button(viewer,"Stop updates")).toBeVisible();

      await login(page,"owner");
      await link(page,"Project health").click();
      await link(page,"Report reviews").click();
      await page.locator("summary").filter({hasText:"Public sharing inventory"}).click();
      await page.getByRole("checkbox",{name:"Include Sales overview"}).check();
      const worksheet=page.waitForEvent("download");
      await button(page,"Download migration worksheet (CSV)").click();
      const plan=readFileSync(await (await worksheet).path(),"utf8");
      for(const field of ["Sales overview","Unknown or unlogged clients","Unverified","Unassigned"])
        expect(plan).toContain(field);
      expect(sql("select count(*) from public_approvals")).toBe("0");
      await link(page,"Dashboards").click();
      await link(page,"Sales overview").click();
      await page.setViewportSize({width:390,height:844});
      const store=page.getByRole("combobox",{name:"Store",exact:true});
      await store.fill("north");
      await store.press("Tab");
      await button(page,"Report editions").click();
      const dialog=page.getByRole("dialog",{name:"Report editions"});
      await expect(dialog).toContainText("Store · All");
      await expect(button(dialog,"Prepare draft")).toHaveCount(0);
      await button(dialog,"Apply filters").click();
      await button(page,"Report editions").click();
      await expect(dialog).toContainText("Store · north");
      await button(dialog,"Prepare draft").click();
      await expect(dialog).toContainText("Store = north");
      page.once("dialog",prompt=>prompt.accept());
      await button(dialog,"Withdraw edition").click();
      await dialog.getByRole("button",{name:/^Open report/}).click();
      await expect(button(dialog,"Download withdrawn draft CSV")).toBeVisible();
      await expect(button(dialog,"Download reviewed CSV")).toHaveCount(0);
      await button(dialog,"All editions").click();
      const approve=async()=>{
        const publish=button(dialog,"Publish to project members");
        await expect(publish).toBeVisible();
        const explanation=dialog.getByRole("textbox");
        if(await explanation.count())await explanation.fill("Reviewed reporting gaps");
        await publish.click();
        await expect(button(dialog,"Prepare corrected edition")).toBeVisible();
        expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
      };
      await button(dialog,"Prepare draft").click();
      await approve();
      const original=sql("select id from report_editions where status='published'");
      expect(original).toMatch(/^[a-f0-9-]{36}$/);
      await button(dialog,"Prepare corrected edition").click();
      await approve();
      await button(dialog,"Close").click();
      await restart(false);
      await login(viewer,"reader");
      await button(viewer,"Report updates").click();
      await viewer.getByRole("button",{name:/Open report · Sales overview .*Correction/}).click();
      const report=viewer.getByRole("dialog",{name:"Report editions"});
      await expect(button(report,"Publish to project members")).toHaveCount(0);
      const draws=[];
      viewer.on("request",request=>{
        if(/\/widgets\/|\/data\?|live=true/.test(request.url()))draws.push(request.url());
      });
      const plot=report.locator(".plot").first();
      await expect(plot).toBeVisible();
      await expect(plot.locator("canvas,svg").first()).toBeVisible();
      await plot.focus();
      await plot.press("ArrowRight");
      await expect(report.locator(".chart-reading").first()).toBeVisible();
      await expect(report.locator(".metric-tools,.open-detail")).toHaveCount(0);
      await button(report,"Exact values").click();
      await expect(report.locator(".edition-reading").first()).toBeVisible();
      await button(report,"Charts").click();
      await expect(plot.locator("canvas,svg").first()).toBeVisible();
      expect(draws).toEqual([]);
      expect(await report.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
      await button(report,"Compare with live").click();
      await expect(report).toContainText("Captured and live readings");
      await report.evaluate(el=>{el.scrollTop=el.scrollHeight;});
      await expect(button(report,"Close")).toBeInViewport();
      await report.locator(".edition-mode").click();
      await button(report,"As reviewed").click();
      const file=viewer.waitForEvent("download");
      await button(report,"Download reviewed CSV").click();
      const csv=readFileSync(await (await file).path(),"utf8");
      for(const field of ["Previous edition","Group state","Capture explanation","Calculation","Selection labels","north",original,"Sales overview"])
        expect(csv).toContain(field);
      await button(report,"Open original edition").click();
      await button(report,"Back to correction").click();
      await expect(button(report,"Compare with original")).toBeEnabled();
      sql("update report_editions set expires_at=now()-interval '1 minute' where id='"+original+"'");
      await button(report,"Open original edition").click();
      await expect(report.getByRole("alert")).toContainText("expired");
      await expect(button(report,"Compare with live")).toBeEnabled();
      await button(report,"Close").click();
      await button(viewer,"Stop updates").click();
      await expect(button(viewer,"Subscribe to reports")).toBeVisible();
      await expect(viewer.getByRole("button",{name:/Open report/})).toHaveCount(0);
    }finally{await viewer.close();}
  });
});
