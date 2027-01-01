import {test,expect} from "@playwright/test";
import {readFileSync} from "node:fs";
import {isolated} from "../../build/isolated.mjs";

test("private capacity preview and backup coverage remain readable on mobile",async({page})=>{
  await isolated(async({origin,sql,token})=>{
    sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
    const project=sql("select project_id from projects where slug='online-store'");
    sql(`insert into backup_operators(project_id,user_id) select '${project}',id from users where portal;
      insert into project_jobs(id,project_id,owner_id,operation,input_revision,stage,result,progress,
        expires_at,last_verified_at,verification_failed_at,verified_at)
      select gen_random_uuid(),'${project}',u.id,op,1,'complete',
        jsonb_build_object('cutoff',now()-interval '2 days','bytes',4096,
          'counts',jsonb_build_object('dashboards',1,'observations',42)),100,
        now()+interval '20 days',now()-interval '1 day',
        case when op='backup' then now() end,case when op='configuration' then now()-interval '1 day' end
      from users u cross join unnest(array['backup','configuration']) op where u.portal`);
    const auth=await token("owner");
    async function send(route,method="GET",body,revision){
      const response=await fetch(origin+"/api/v1/projects/"+project+route,{method,
        headers:{authorization:"Bearer "+auth,"content-type":"application/json",
          ...(revision?{"if-match":'"'+revision+'"'}:{})},body:JSON.stringify(body)});
      expect(response.ok,route).toBeTruthy();
      return response.json();
    }
    const [board]=await send("/dashboards");
    const source=board.design.pages[0];
    const view=await send("/views","POST",{dashboard:board.id,page:source.id,publication:board.revision,
      name:"Order review",team:true,default:false,selection:{from:"2028-02-29",to:"2028-03-01",
        period:"fixed",filters:[{field:source.sections[0].widgets[0].filterField,values:["north"]}]}});
    await send("/reviews/"+view.id,"PUT",{enabled:true,frequency:"monthly",viewRevision:view.revision,
      publication:view.publication},1);
    const second=await send("/views","POST",{dashboard:board.id,page:source.id,publication:board.revision,
      name:view.name,team:true,default:false,selection:{...view.selection,filters:[]}});
    await send("/reviews/"+second.id,"PUT",{enabled:true,frequency:"monthly",viewRevision:second.revision,
      publication:second.publication},1);
    const link=name=>page.getByRole("link",{name,exact:true});
    const fits=async locator=>expect(await locator.evaluate(el=>el.scrollWidth<=el.clientWidth&&
      document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.goto(origin);
    for(const name of ["Sign in","owner","Online Store","Project health","Report reviews"])await link(name).click();
    const forecast=page.getByRole("region",{name:"Edition forecast"});
    await forecast.locator("summary").press("Enter");
    await expect(forecast).toContainText("Order review");
    for(const id of [view.id,second.id]){
      await expect(forecast).toContainText(id.slice(0,8));
      await expect(page.getByRole("button",{name:"Pause Order review · "+id.slice(0,8)})).toHaveCount(1);
    }
    await page.locator(".schedule-form select").nth(0).selectOption(board.id);
    await page.locator(".schedule-form select").nth(1).selectOption(view.id);
    await expect(page.getByText(/proposed schedule fits/)).toBeVisible();
    await expect(forecast).toContainText("No projected conflict");
    await page.setViewportSize({width:360,height:800});
    await fits(forecast);
    await expect(forecast.locator("tbody tr").first()).toHaveCSS("display","grid");
    expect((await send("/reviews"))[0].cadence.enabled).toBe(true);
    await page.setViewportSize({width:1280,height:800});
    await link("Backups").click();
    const history=page.locator(".backup-history");
    const full=history.locator("tr").filter({hasText:"Full project package"});
    const config=history.locator("tr").filter({hasText:"Configuration only"});
    await expect(full).toContainText("Verification failed");
    await expect(full).toContainText("Last successful verification");
    await expect(full.getByText("Restore a copy")).toHaveCount(0);
    await expect(config.getByText("Restore a copy")).toBeVisible();
    await full.locator("summary").press("Enter");
    await expect(full).toContainText("Observations · 42");
    await expect(full).toContainText("private decisions");
    await fits(history);
    await page.setViewportSize({width:360,height:800});
    await fits(history);
    await expect(full).toHaveCSS("display","grid");
    expect(await full.locator(".backup-coverage").evaluate(el=>el.clientWidth)).toBeGreaterThan(240);
    await full.scrollIntoViewIfNeeded();
    await page.screenshot({path:"src/Host.Tests/bin/TestRuns/package-coverage.png",animations:"disabled"});
    await config.getByText("Restore a copy").press("Enter");
    await expect(page.getByText(/Excluded .*Observations/).last()).toBeVisible();
    await page.getByRole("button",{name:"Back",exact:true}).click();
    await expect(history).toBeVisible();
    await expect(config.getByText("Restore a copy")).toBeFocused();
    sql("update project_jobs set expires_at=now()+interval '3 seconds' where operation='configuration'");
    await page.getByRole("button",{name:"Refresh",exact:true}).click();
    await expect(config.getByText("Recovery window closed").first()).toBeVisible();
    await expect(config.getByText("Restore a copy")).toHaveCount(0);
  });
});
