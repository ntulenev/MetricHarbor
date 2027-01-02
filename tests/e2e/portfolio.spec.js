import {test,expect} from "@playwright/test";
import {isolated} from "../../build/isolated.mjs";
import {readFileSync} from "node:fs";
import {randomUUID} from "node:crypto";
import {metricSpec,schemaSpec} from "../../client/project-standard.js";
import {starterPlan} from "../../client/starter-design.js";

function projectWriter(root,project,owner){
  return async(path,data,revision)=>{
    const r=await fetch(root+"/projects/"+project+path,{method:"POST",
      headers:{authorization:"Bearer "+owner,"content-type":"application/json",...(revision?{"If-Match":String(revision)}:{})},
      body:JSON.stringify(data)});
    const result=await r.json();
    expect(r.ok,path+" "+result.code).toBe(true);
    return result;
  };
}

test("portfolio reads pins, protects membership and clears revoked results",async({page})=>{
  await isolated(async({origin,sql,token})=>{
    sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
    const root=origin+"/api/v1";
    const reader=await token("reader"),owner=await token("owner"),service=await token("test-collector");
    const headers=jwt=>({authorization:"Bearer "+jwt,"content-type":"application/json"});
    const get=async(path,jwt=reader)=>{
      const response=await fetch(root+path,{headers:headers(jwt)});
      expect(response.status,path).toBe(200);
      return response.json();
    };
    const admin=sql("select id from users where subject='owner'");
    const create=await fetch(root+"/projects",{method:"POST",headers:headers(owner),
      body:JSON.stringify({name:"Online Store",slug:"private-third",admin})});
    expect(create.status).toBe(201);
    const hidden=await create.json();
    const list=await get("/portfolio");
    expect(list.every(p=>p.canReviewQuality===false)).toBe(true);
    expect(list.map(p=>p.name)).toEqual(["Engineering","Online Store"]);
    expect(await get("/portfolio?cursor=1&limit=1")).toEqual(list.slice(1,2));
    const discovery="/projects/"+list[0].id+"/metric-discovery";
    expect(await get(discovery+"?cursor=1&limit=1")).toEqual((await get(discovery)).slice(1,2));
    expect(JSON.stringify(list)).not.toContain(hidden.id);
    expect((await fetch(root+"/portfolio",{headers:headers(service)})).status).toBe(403);
    const selections=[];
    for(const p of list){
      const metric=(await get("/projects/"+p.id+"/metric-discovery")).find(m=>m.key==="volume");
      selections.push({project:p.id,key:metric.key,version:metric.version,dashboard:metric.publications[0].dashboard});
    }
    for(const query of ["filter.store=north","filters=north","interval=month","dashboard=other"]){
      const response=await fetch(root+"/portfolio/read?"+query,{method:"POST",headers:headers(reader),
        body:JSON.stringify({selections,from:"2028-02-29",to:"2028-03-01",disjoint:true})});
      expect(response.status).toBe(400);
      expect((await response.json()).code).toBe("invalid_request");
    }
    const query=async(pins,status=200,jwt=reader)=>{
      const r=await fetch(root+"/portfolio/read",{method:"POST",headers:headers(jwt),
        body:JSON.stringify({selections:pins,from:"2028-02-29",to:"2028-03-01",disjoint:true})});
      const result=await r.json();
      expect(r.status,JSON.stringify(result).slice(0,160)).toBe(status);
      return result;
    };
    const latency=(await get(discovery)).find(m=>m.key==="latency");
    const prepared={project:list[0].id,key:latency.key,version:latency.version,dashboard:latency.publications[0].dashboard};
    const failure=await query([selections[1],prepared],422);
    expect(failure.code).toBe("incompatible_grain");
    expect(failure.errors[0]).toMatchObject({row:2,field:"selections"});
    await query([prepared,{...selections[1],project:hidden.id}],404);
    const results=await query(selections);
    expect(results.combined.reason).toBe("unit");
    expect(results.rows[1].total.points[0].exactValue).toBe("25");
    await query([selections[0],selections[0]],400);
    await query([{...selections[0],version:99}],404);
    await query([{...selections[1],project:hidden.id}],404);
    await query(selections,403,service);
    // Apply the same standard to a third project with a different event population.
    const example=await get("/projects/"+list[1].id+"/metrics/volume?version=1",owner);
    const post=projectWriter(root,hidden.id,owner);
    const source=await post("/datasets",schemaSpec(example.schema));
    await post("/datasets/"+source.id+"/imports",{batchId:randomUUID(),schemaVersion:source.version,
      mode:"append",rows:[{observedAt:"2028-02-29T08:00:00Z",store:"west",region:"Hills",count:7,revenue:210}]});
    const metric=await post("/metrics",{...metricSpec(example),datasetId:source.id,owner:"Lead"});
    const plan=starterPlan(metric,{name:"Regional volumes",dimension:source.fields.find(f=>f.key==="store").id,
      from:"2028-02-29",to:"2028-03-01"},randomUUID());
    const {audienceRevision}=await post("/dashboards/templates/preview",plan);
    const {dashboard}=await post("/dashboards/templates/apply",plan,audienceRevision);
    await post("/dashboards/"+dashboard.id+"/publish?audienceRevision="+audienceRevision,{},dashboard.revision);
    const pair=[selections[1],{...selections[1],project:hidden.id,dashboard:dashboard.id}];
    const joined=await query(pair,200,owner);
    expect(joined.combined.reason).toBeFalsy();
    expect(joined.combined.reading.exactValue).toBe("32");
    await query(pair,404,reader);
    const weighted=await post("/metrics",{...metricSpec(example),key:"weighted",name:"Weighted volume",
      datasetId:source.id,owner:"Lead",aggregation:"weightedAvg",weightField:"revenue"});
    const second=starterPlan(weighted,{name:"Regional weights",dimension:source.fields.find(f=>f.key==="store").id,
      from:"2028-02-29",to:"2028-03-01"},randomUUID());
    const preview=await post("/dashboards/templates/preview",second);
    const weightedBoard=(await post("/dashboards/templates/apply",second,preview.audienceRevision)).dashboard;
    await post("/dashboards/"+weightedBoard.id+"/publish?audienceRevision="+preview.audienceRevision,{},weightedBoard.revision);
    await post("/datasets/"+source.id+"/imports",{batchId:randomUUID(),schemaVersion:source.version,
      mode:"upsert",rows:[{observedAt:"2028-02-29T08:00:00Z",store:"west",region:"Hills",count:7,revenue:-1}]});
    const invalid={...pair[1],key:weighted.key,dashboard:weightedBoard.id};
    for(const pins of [[invalid,...selections],[selections[0],invalid,selections[1]],[...selections,invalid]]){
      const error=await query(pins,422,owner);
      expect(error.code).toBe("negative_weight");
      expect(error.errors[0]).toMatchObject({row:pins.indexOf(invalid)+1,field:"selections"});
    }
    await query([invalid,selections[0]],404,reader);
    const duplicate=starterPlan(metric,{name:"Regional volumes",dimension:source.fields.find(f=>f.key==="store").id,
      from:"2028-02-29",to:"2028-03-01"},randomUUID());
    const approval=await post("/dashboards/templates/preview",duplicate);
    const copy=(await post("/dashboards/templates/apply",duplicate,approval.audienceRevision)).dashboard;
    await post("/dashboards/"+copy.id+"/publish?audienceRevision="+approval.audienceRevision,{},copy.revision);
    const adminPage=await page.context().browser().newPage({viewport:{width:320,height:820}});
    try{
      await adminPage.goto(origin);
      for(const name of ["Sign in","owner"])await adminPage.getByRole("link",{name,exact:true}).click();
      await adminPage.getByRole("button",{name:"Project portfolio"}).click();
      for(const [slug,key] of [["private-third","weighted"],["online-store","volume"]]){
        const label="Online Store · /"+slug;
        const checkbox=adminPage.getByRole("checkbox",{name:label,exact:true});
        await checkbox.press("Space");
        const select=adminPage.getByLabel("Metric for "+label);
        await expect(select).toBeEnabled();
        await expect(checkbox).toBeFocused();
        if(slug==="private-third"){
          const choices=select.locator("option").filter({hasText:"Regional volumes"});
          await expect(choices).toHaveCount(2);
          expect(new Set(await choices.allTextContents()).size).toBe(2);
          await select.selectOption(await choices.last().getAttribute("value"));
          const label=await adminPage.locator(".portfolio-pin").innerText();
          await adminPage.getByRole("button",{name:"Refresh membership"}).press("Enter");
          await expect(adminPage.locator(".portfolio-pin")).toHaveText(label);
        }
        await select.selectOption(await select.locator("option").filter({hasText:key+" v1"}).first().getAttribute("value"));
      }
      await adminPage.getByLabel("From",{exact:true}).fill("2028-02-29");
      await adminPage.getByLabel("Until (exclusive)").fill("2028-03-01");
      await adminPage.getByRole("checkbox",{name:/Combine where/}).check();
      await adminPage.getByRole("button",{name:"Compare readings"}).click();
      await expect(adminPage.locator("#portfolio-refusal")).toContainText("negative weight");
      await adminPage.getByRole("button",{name:"Retry without Online Store · /private-third"}).press("Enter");
      const remaining=adminPage.locator("#portfolio-readings");
      await expect(remaining).toContainText("Online Store · /online-store");
      await expect(remaining).toContainText("25 orders");
      expect(await adminPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    }finally{await adminPage.close();}
    const revoke=(subject,project)=>sql("delete from memberships where project_id='"+project+
      "' and user_id=(select id from users where subject='"+subject+"')");
    revoke("owner",list[0].id);
    expect((await get("/portfolio",owner)).map(p=>p.name)).not.toContain("Engineering");
    await query(selections,404,owner);

    await page.setViewportSize({width:360,height:800});
    await page.goto(origin);
    for(const name of ["Sign in","reader"])await page.getByRole("link",{name,exact:true}).click();
    const button=name=>page.getByRole("button",{name,exact:true});
    await button("Project portfolio").press("Enter");
    for(const p of list){
      await page.getByRole("checkbox",{name:p.name,exact:true}).press("Space");
      const select=page.getByLabel("Metric for "+p.name);
      await expect(select).toBeEnabled();
      await expect(page.getByRole("checkbox",{name:p.name,exact:true})).toBeFocused();
      const option=await select.locator("option").filter({hasText:"volume v1"}).first().getAttribute("value");
      await select.selectOption(option);
    }
    await page.getByLabel("From",{exact:true}).fill("2028-02-29");
    await page.getByLabel("Until (exclusive)").fill("2028-03-01");
    const engineering=page.getByLabel("Metric for Engineering");
    const choose=async key=>engineering.selectOption(await engineering.locator("option").filter({hasText:key+" v1"}).first().getAttribute("value"));
    await choose("latency");
    await button("Compare readings").press("Enter");
    await expect(page.locator("#portfolio-refusal")).toBeFocused();
    await expect(page.locator("#portfolio-refusal")).toContainText("Engineering · Lead time P75");
    await button("Retry without Engineering").press("Enter");
    await expect(page.getByText("25 orders",{exact:true})).toBeVisible();
    await expect(page.locator("#portfolio-readings")).not.toContainText("Combined reading");
    await page.getByRole("checkbox",{name:"Engineering",exact:true}).press("Space");
    await choose("volume");
    await button("Refresh membership").press("Enter");
    await expect(button("Compare readings")).toBeEnabled();
    await expect(button("Refresh membership")).toBeFocused();
    for(const width of [320,390]){
      await page.setViewportSize({width,height:800});
      const dates=page.locator(".portfolio-dates input");
      expect((await dates.nth(1).boundingBox()).y).toBeGreaterThan((await dates.first().boundingBox()).y);
      await expect(page.locator(".portfolio-pin").filter({hasText:"Releases"})).toContainText("v1 · releases");
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    }
    const until=page.getByLabel("Until (exclusive)");
    await until.fill("2031-04-04");
    await expect(button("Compare readings")).toBeDisabled();
    await expect(page.locator("#portfolio-period")).toContainText("Shorten");
    await expect(until).toHaveAttribute("aria-invalid","true");
    await until.fill("2028-02-28");
    await expect(page.locator("#portfolio-period")).toContainText("after");
    await until.fill("2028-03-01");
    await expect(until).toHaveAttribute("aria-invalid","false");
    await button("Compare readings").press("Enter");
    await expect(page.locator("#portfolio-readings")).toBeFocused();
    await expect(page.getByText("25 orders",{exact:true})).toBeVisible();
    await expect(page.getByText(/Units differ/)).toBeVisible();
    await page.getByText("Daily trend · orders").press("Enter");
    await expect(page.getByRole("region",{name:"Online Store daily values"})).toContainText("2028-02-29");
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const sourceLink=page.locator("#portfolio-readings a[target=_blank]").first();
    const [opened]=await Promise.all([page.waitForEvent("popup"),sourceLink.click()]);
    await expect(opened.locator("main")).toContainText("Sales overview");
    await expect(opened.locator("#share-result")).toHaveText("Shared filters applied.");
    await expect(opened.locator('input[type=date]').first()).toHaveValue("2028-02-29");
    await opened.close();
    await page.bringToFront();
    await expect(button("Compare readings")).toBeEnabled();
    await expect(page.getByLabel("Metric for Online Store")).not.toHaveValue("");
    await expect(page.getByLabel("Metric for Engineering")).not.toHaveValue("");
    revoke("reader",list[1].id);
    await button("Compare readings").press("Enter");
    await expect(button("Recheck membership")).toBeVisible();
    await expect(page.locator("#content")).not.toContainText("Online Store");
    const visible=await get("/portfolio");
    expect(visible.map(p=>p.id)).toEqual([list[0].id]);
    const refusal=await query(selections,404);
    expect(JSON.stringify(refusal)).not.toContain(list[1].id);
    revoke("reader",list[0].id);
    expect(await get("/portfolio")).toEqual([]);
    await button("Recheck membership").press("Enter");
    await expect(page.getByText("No active project memberships.")).toBeVisible();
  });
});

test("a reader sees excluded pairs, missing rates and measured zero without opening the definition",async({page})=>{
  await isolated(async({origin,sql,token})=>{
    sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
    const project=sql("select project_id from projects where slug='online-store'");
    const post=projectWriter(origin+"/api/v1",project,await token("owner"));
    const dataset=await post("/datasets",{name:"Dispatch",key:"dispatch",timeZone:"UTC",grain:"instant",fields:[
      {name:"Route",key:"route",type:"text",required:true,keyPart:true},
      {name:"On time",key:"within",type:"number",required:false,keyPart:false},
      {name:"Total",key:"total",type:"number",required:false,keyPart:false}
    ]});
    const entry=(date,route,within,total)=>({observedAt:"2028-02-"+date+"T09:00:00Z",route,within,total});
    await post("/datasets/"+dataset.id+"/imports",{batchId:randomUUID(),schemaVersion:1,mode:"append",rows:[
      entry(26,"east",5,5),entry(26,"west",null,3),entry(27,"east",null,2),
      entry(28,"east",0,0),entry(29,"east",0,5)
    ]});
    const metric=await post("/metrics",{key:"on_time",name:"On time",datasetId:dataset.id,
      owner:"Lead",description:"Dispatch rate",valueField:"within",denominatorField:"total",
      aggregation:"ratioOfSums",unit:"%",precision:1,dimensions:["route"]});
    const from="2028-02-26",to="2028-03-01";
    const plan=starterPlan(metric,{name:"Dispatch rates",dimension:dataset.fields.find(f=>f.key==="route").id,from,to},randomUUID());
    const {audienceRevision}=await post("/dashboards/templates/preview",plan);
    const {dashboard}=await post("/dashboards/templates/apply",plan,audienceRevision);
    await post("/dashboards/"+dashboard.id+"/publish?audienceRevision="+audienceRevision,{},dashboard.revision);
    await page.setViewportSize({width:320,height:780});
    await page.goto(origin);
    for(const name of ["Sign in","reader"])await page.getByRole("link",{name,exact:true}).click();
    await page.getByRole("button",{name:"Project portfolio"}).press("Enter");
    await page.getByRole("checkbox",{name:"Online Store",exact:true}).press("Space");
    const select=page.getByLabel("Metric for Online Store");
    await select.selectOption(await select.locator("option").filter({hasText:"on_time v1"}).first().getAttribute("value"));
    await page.getByLabel("From",{exact:true}).fill(from);
    await page.getByLabel("Until (exclusive)").fill(to);
    await page.getByRole("button",{name:"Compare readings"}).press("Enter");
    await expect(page.locator(".portfolio-value")).toHaveText("50 %");
    await expect(page.getByText("2 incomplete pairs excluded",{exact:true})).toBeVisible();
    await page.getByText("Daily trend · %").press("Enter");
    const trend=page.getByRole("region",{name:"Online Store daily values"});
    const day=date=>trend.locator("div").filter({hasText:"2028-02-"+date});
    await expect(day(26)).toContainText("1 incomplete pair excluded");
    await expect(day(27)).toContainText("No complete pairs");
    await expect(day(28)).toContainText("Zero denominator");
    await expect(day(29).locator(".trend-track.zero")).toBeVisible();
    await expect(day(29).locator(".trend-note")).toHaveCount(0);
    expect(await trend.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  });
});
