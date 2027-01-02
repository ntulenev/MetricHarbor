import {test,expect} from "@playwright/test";
import {isolated} from "../../build/isolated.mjs";
import {templateDemo,mapLocal} from "../../build/template-demo.mjs";
import {readFileSync} from "node:fs";

test("reuse a publication with destination readings, cancellation, audience checks and safe replay",async({page})=>{
  await isolated(async({origin,sql,token})=>{
    sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
    const demo=await templateDemo(origin,token);
    const {api,source,destination,sourceMetric,board,base,template,plan,expected}=demo;
    const templates=base+"/dashboards/templates";
    const preview=templates+"/preview",apply=templates+"/apply";
    const before=()=>api(base+"/dashboards?draft=true");
    const count=(await before()).length;
    const reader=await token("reader");
    for(const text of [source.id,sourceMetric.id,board.id,"Platform","editor","publicAddress","observedAt"])
      expect(JSON.stringify(template)).not.toContain(text);
    expect(template.pages[0].sections[0].widgets[1].detailPage).toBe(1);
    await api(demo.exportPath,undefined,null,"GET",403,reader);
    await api(preview,plan,null,"POST",403,reader);
    await api(apply,plan,destination.revision,"POST",403,reader);
    await api(demo.exportPath.replace(/=\d+$/,"=1"),undefined,null,"GET",412);
    const wrong=await api(base+"/metrics/volume");
    const invalid={...plan,bindings:[{...plan.bindings[0],id:wrong.id}]};
    expect((await api(apply,invalid,destination.revision,"POST",422)).code).toBe("incompatible_aggregation");
    const duplicate=structuredClone(plan);
    duplicate.bindings[0].fields[1]=duplicate.bindings[0].fields[0];
    await api(preview,duplicate,null,"POST",422);
    const foreign={...plan,bindings:[{...plan.bindings[0],id:sourceMetric.id}]};
    await api(apply,foreign,destination.revision,"POST",422);
    const broken=structuredClone(plan);
    broken.template.pages[0].sections[0].widgets[1].layout.y=0;
    await api(apply,broken,destination.revision,"POST",422);
    const sample=await api(preview,plan);
    expect((await api(apply,plan,null,"POST",428)).code).toBe("missing_revision");
    expect(sample.readings[0].points[0].value).toBe(expected);
    expect(sample.dashboard.publishedAt).toBeNull();
    expect(sample.dashboard.design.pages[0].sections[0].widgets[1].detail.dashboard).toBe(sample.dashboard.id);
    expect((await before()).length).toBe(count);

    const button=name=>page.getByRole("button",{name,exact:true});
    const link=name=>page.getByRole("link",{name,exact:true});
    await page.goto(origin);
    for(const name of ["Sign in","owner","Engineering"])await link(name).click();
    const row=page.locator(".board-link").filter({hasText:"Stability"});
    page.once("dialog",dialog=>dialog.accept());
    const download=page.waitForEvent("download");
    await row.getByRole("button",{name:"Save template"}).click();
    const exported=JSON.parse(readFileSync(await (await download).path(),"utf8"));
    expect(exported.pages).toEqual(template.pages);
    await page.goto(origin+"/#"+destination.id+"/overview");
    async function open(){
      await button("Use a template").click();
      await page.getByLabel("Template file").setInputFiles(demo.file);
      const metric=page.getByLabel("Destination metric 1");
      await expect(metric).toHaveValue("");
      await metric.selectOption(await metric.locator("option").filter({hasText:"· volume v1"}).getAttribute("value"));
      await expect(page.locator(".unresolved")).toContainText("Unit must be releases");
      await expect(button("Preview draft")).toBeDisabled();
      await mapLocal(page);
      await button("Preview draft").click();
    }
    await open();
    await expect(page.locator(".kpi")).toContainText(String(expected));
    await expect(page.locator(".plot svg")).toBeVisible();
    await expect(page.locator(".rank-controls")).toContainText("3 of 3 groups");
    await button("Change mapping").click();
    await expect(page.getByLabel("New local value for team")).toHaveValue("East");
    await button("Cancel").click();
    await expect(button("Use a template")).toBeVisible();
    expect((await before()).length).toBe(count);
    const [local]=await api(base+"/dashboards");
    const shared=await api(base+"/public-approvals",{publications:[
      {dashboard:local.id,revision:local.revision}]},destination.revision,"PUT");
    await api(apply,plan,sample.audienceRevision,"POST",412);
    await open();
    await expect(page.locator(".template-review")).toContainText("Visitor access requires separate approval");
    await button("Create draft").click();
    await expect(button("Publish")).toBeVisible();
    const after=await before();
    expect(after).toHaveLength(count+1);
    const draft=after.find(b=>b.design.name===plan.name);
    expect(draft.id).not.toBe(board.id);
    expect(draft.design.pages[0].sections[0].widgets[0].metricId).toBe(demo.local.id);
    const published=base+"/dashboards/"+draft.id;
    await api(published,undefined,null,"GET",404);
    await api(published+"/publish",{},draft.revision,"POST",428);
    const replay=await api(apply,plan,shared.revision);
    expect(replay.existing).toBe(true);
    expect(replay.dashboard.id).toBe(draft.id);
    expect((await before()).length).toBe(count+1);
    page.once("dialog",async dialog=>{
      expect(dialog.message()).toContain("until an administrator approves");
      await dialog.accept();
    });
    await button("Publish").click();
    await expect(button("Edit dashboard")).toBeVisible();
    await expect(page.locator(".kpi")).toContainText(String(expected));
    await page.locator(".plot").press("End");
    await button("Open details for East").first().click();
    await expect(page.locator(".rank-controls")).toContainText("2 of 2 groups");
    const same=await api(apply,plan,shared.revision);
    expect(same.dashboard.id).toBe(draft.id);
    expect(same.dashboard.revision).toBe(draft.revision+1);

    const analyst=await token("analyst");
    await api(base+"/integrations",{subject:"analyst",datasets:[demo.local.schema.id],profile:"viewer",
      expires:new Date(Date.now()+3600000).toISOString()},null,"POST",201);
    const discover=term=>api(base+"/metric-discovery?search="+term,undefined,null,"GET",200,analyst);
    expect(await discover("orders")).toEqual([]);
    const accessible=await discover("deployments");
    expect(accessible.map(x=>x.key)).toEqual(["deployments"]);
    expect(accessible[0].publications.map(x=>x.name)).toEqual([plan.name]);
    await api(published+"/template?publication="+same.dashboard.revision,undefined,null,"GET",403,analyst);

    // Rebind an external action in another independently exported layout.
    const extra=structuredClone(plan);
    extra.template.id=exported.id;
    extra.name="Weekly breakdown";
    const action=extra.template.pages[0].sections[0].widgets[1];
    action.external=true;
    action.detailPage=null;
    extra.widgets[1].detail={dashboard:board.id,page:board.id};
    await api(apply,extra,shared.revision,"POST",422);
    extra.widgets[1].detail={dashboard:draft.id,page:draft.design.pages[1].id};
    await api(preview,extra);

    // Fail after inserting the dashboard and revision, then verify every dependent row rolls back.
    const inventory=()=>sql("select (select count(*) from dashboards),(select count(*) from dashboard_revisions),"+
      "(select count(*) from widget_metrics)");
    const baseline=inventory();
    sql("create function fail_pin() returns trigger language plpgsql as $$ begin raise exception 'test'; end $$;"+
      "create trigger fail_pin before insert on widget_metrics for each row execute function fail_pin();");
    expect((await api(apply,extra,shared.revision,"POST",500)).code).toBe("server_error");
    expect(inventory()).toEqual(baseline);
    sql("drop trigger fail_pin on widget_metrics;drop function fail_pin();");
    const attempts=await Promise.all([api(apply,extra,shared.revision),api(apply,extra,shared.revision)]);
    expect(attempts.map(t=>t.existing).sort()).toEqual([false,true]);
    expect(attempts[0].dashboard.id).toBe(attempts[1].dashboard.id);
    expect(await before()).toHaveLength(count+2);
  });
});
