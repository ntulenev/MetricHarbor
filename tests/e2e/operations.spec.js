import {test,expect} from "@playwright/test";
import {isolated} from "../../build/isolated.mjs";
import {readFileSync} from "node:fs";
import {randomUUID} from "node:crypto";
import {Client} from "@modelcontextprotocol/sdk/client/index.js";
import {StreamableHTTPClientTransport} from "@modelcontextprotocol/sdk/client/streamableHttp.js";

test("five active workspaces reconcile delivery windows and operator visibility",async({page})=>{
  await isolated(async({origin,sql,token})=>{
    sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
    const owner=await token("owner"),reader=await token("reader");
    const admin=sql("select id from users where subject='owner'");
    async function send(path,method="GET",body,status=200,who=owner){
      const response=await fetch(origin+"/api/v1/projects"+path,{method,headers:{
        authorization:"Bearer "+who,"content-type":"application/json",
        ...(method==="PUT"?{"if-match":"1"}:{})
      },body:JSON.stringify(body)});
      expect(response.status,path).toBe(status);
      return response.json();
    }
    let deliveryId,overlapId,rulePath;
    for(let i=1;i<=3;i++){
      const p=await send("","POST",{admin,name:"Sample "+i,slug:"sample-"+i},201);
      const base="/"+p.id;
      const d=await send(base+"/datasets","POST",{key:"events",name:"Events",grain:"instant",timeZone:"UTC",
        fields:[{key:"quantity",name:"Quantity",type:"number",required:true,keyPart:false}]},201);
      const path=base+"/quality/rules/"+d.id;
      const rule={period:"monthly",graceBusinessDays:2,graceHours:6,minimumRows:1,groupField:null,groups:[]};
      await send(path,"PUT",{...rule,graceBusinessDays:21},400);
      const saved=await send(path,"PUT",rule);
      expect(saved.latest.window.start).toMatch(/-01$/);
      expect(saved.latest.status).toBe("missing_delivery");
      expect((await send(base+"/quality/rules"))[0].rule.graceBusinessDays).toBe(2);
      await send(base+"/workspace/health","GET",undefined,404,reader);
      if(i===1){
        rulePath="/api/v1/projects"+base+"/quality/rules";
        const history=path+"/history?from="+saved.latest.window.start;
        expect((await send(history,"POST",{},428)).code).toBe("missing_revision");
        const response=await fetch(origin+"/api/v1/projects"+history,{method:"POST",
          headers:{authorization:"Bearer "+owner,"If-Match":'"'+saved.revision+'"'}});
        expect(response.status).toBe(200);
        expect(await response.json()).toBe(0);
        const subject="sample-collector";
        await send(base+"/integrations","POST",{subject,profile:"writer",datasets:[d.id],
          expires:new Date(Date.now()+3600000).toISOString()},201);
        const writer=await token(subject);
        const rows=Array.from({length:26},(_,n)=>({quantity:1,observedAt:new Date(Date.UTC(2024,0,1,n)).toISOString()}));
        const imports=base+"/datasets/"+d.id+"/imports";
        const batch={mode:"upsert",batchId:randomUUID(),rows,schemaVersion:1};
        deliveryId=batch.batchId;
        expect((await send(imports,"POST",batch,200,writer)).inserted).toBe(26);
        expect((await send(imports,"POST",batch,200,writer)).inserted).toBe(26);
        const stamp=()=>sql(`select last_imported_at from datasets where id='${d.id}'`);
        const initial=stamp();
        const changed=[{...rows[0],quantity:39}];
        const unnamed={batchId:randomUUID(),rows:changed,schemaVersion:1};
        const pending=async()=>(await send(base+"/quality/rules"))[0].pendingPeriods;
        const beforePending=await pending();
        for(const query of ["mode=append","dryRun=true","mod=append","mode=append&mode=upsert"]){
          for(const url of [imports+"/validate",imports]){
            const body=query==="mode=append"?unnamed:{...unnamed,mode:"upsert"};
            expect((await send(url+"?"+query,"POST",body,400,writer)).code).toBe("invalid_request");
          }
        }
        expect(await pending()).toBe(beforePending);
        const malformed=[{...unnamed,writeMode:"append"},{...unnamed,schemaVersion:0},
          {...unnamed,schemaVersion:-1},{...unnamed,schemaVersion:undefined}];
        for(const invalid of malformed){
          for(const url of [imports+"/validate",imports])
            expect((await send(url,"POST",invalid,400,writer)).code).toBe("invalid_request");
        }
        await send(imports+"/"+unnamed.batchId,"GET",undefined,404,writer);
        expect((await send(imports+"/validate","POST",unnamed,200,writer)).updated).toBe(1);
        expect((await send(imports+"/validate","POST",{...unnamed,mode:"append"},409,writer)).code)
          .toBe("duplicate_key");
        expect((await send(imports+"/validate","POST",{...unnamed,schemaVersion:2},409,writer)).code)
          .toBe("schema_conflict");
        expect(stamp()).toBe(initial);
        expect(sql("select sum(revision) from observations where dataset_id='"+d.id+"'")).toBe("26");
        const identical={...batch,batchId:randomUUID()};
        const noop=await send(imports,"POST",identical,200,writer);
        expect([noop.inserted,noop.updated,noop.unchanged]).toEqual([0,0,26]);
        expect(stamp()).toBe(initial);
        overlapId=identical.batchId;
        const reconcile=imports+"/reconcile";
        const manifest=[deliveryId,overlapId,deliveryId,randomUUID()];
        const evidence=await send(reconcile,"POST",manifest);
        expect(evidence.receipts).toHaveLength(2);
        expect([evidence.acceptedRows,evidence.distinctKeys]).toEqual([52,26]);
        expect(JSON.stringify(evidence)).not.toMatch(/KeyMarks|observedAt|quantity/i);
        await send(reconcile,"POST",manifest,404,reader);
        await send(reconcile,"POST",manifest,403,writer);
        const [issue]=await send(base+"/quality/issues");
        await send(base+"/quality/issues/"+issue.id,"GET",undefined,404,reader);
        const changedOne={...batch,batchId:randomUUID(),rows:rows.map((r,j)=>j?r:{...r,quantity:3})};
        const preview=await send(imports+"/validate","POST",changedOne,200,writer);
        expect([preview.updated,preview.unchanged]).toEqual([1,25]);
        const actual=await send(imports,"POST",changedOne,200,writer);
        expect([actual.updated,actual.unchanged]).toEqual([1,25]);
        expect(sql(`select sum(revision) from observations where dataset_id='${d.id}'`)).toBe("27");
        const race={...batch,batchId:randomUUID()};
        expect((await send(imports+"/validate","POST",race,200,writer)).updated).toBe(1);
        const changes=rows.map(row=>({...row,quantity:2}));
        const next={...batch,rows:changes,batchId:randomUUID()};
        for(const path of [imports+"/validate",imports])
          expect((await send(path,"POST",next,409,writer)).code).toBe("review_required");
        const client=new Client({name:"sample",version:"1.0.0"});
        await client.connect(new StreamableHTTPClientTransport(new URL("/mcp/admin",origin),{
          requestInit:{headers:{Authorization:"Bearer "+await token(subject,"mcp/admin")}}
        }));
        try{
          for(const name of ["validate_batch","upsert_rows"]){
            for(const invalid of malformed){
              const reply=await client.callTool({name,arguments:{projectId:p.id,datasetId:d.id,...invalid}});
              expect(reply.structuredContent.code).toBe("invalid_request");
            }
            await send(imports+"/"+unnamed.batchId,"GET",undefined,404,writer);
            const result=await client.callTool({name,arguments:{projectId:p.id,datasetId:d.id,
              batchId:randomUUID(),schemaVersion:1,rows:changes}});
            expect(result.structuredContent.code).toBe("review_required");
          }
        }finally{await client.close();}
        expect((await send(imports+"/"+next.batchId)).status).toBe("rejected");
        expect((await send(imports,"POST",{...next,batchId:randomUUID()})).updated).toBe(26);
        expect((await send(imports,"POST",race,409,writer)).code).toBe("review_required");
        expect((await send(imports+"/validate","POST",race,409,writer)).code).toBe("review_required");
        // The uploads predate the current window. Settle the finding before the periodic worker runs.
        const checked=await send(base+"/quality/check","POST",{});
        expect(checked.find(r=>r.dataset===d.id).latest.status).toBe("old_observations");
        for(let i=0;i<9;i++)await send(imports,"POST",{...race,batchId:randomUUID()},409,writer);
        const refusals=await send(imports+"?rejectedOnly=true&limit=20");
        expect(refusals.length).toBeGreaterThan(10);
        expect(refusals.every(r=>r.status==="rejected")).toBeTruthy();
        expect((await send(imports+"/validate","POST",batch,200,writer)).inserted).toBe(26);
        expect((await send(imports+"/validate","POST",{...batch,rows:changes},409,writer)).code)
          .toBe("batch_conflict");
      }
    }
    await page.setViewportSize({width:360,height:800});
    await page.goto(origin);
    for(const name of ["Sign in","owner"])await page.getByRole("link",{name,exact:true}).click();
    await page.route(origin+rulePath,async route=>{
      const response=await route.fetch();
      const [rule]=await response.json();
      await route.fulfill({response,json:[{...rule,pendingPeriods:3}]});
    },{times:1});
    await page.getByRole("button",{name:"Operations",exact:true}).press("Enter");
    const queue=page.getByRole("link",{name:"Events · 3 pending"});
    await expect(queue).toHaveAttribute("href",/^\/sample-1\/health\/[^/]+\/window$/);
    const focused=await page.context().newPage();
    try{
      const lookups=[];
      focused.on("request",request=>{
        if(/find-rows|migration-panel/.test(request.url()))lookups.push(request.url());
      });
      await focused.goto(new URL(await queue.getAttribute("href"),origin).href);
      await expect(focused.getByRole("heading",{name:"Events",exact:true})).toBeVisible();
      await expect(focused.locator("details.quality-rule[open] .monitoring")).toContainText("No pending checks");
      await focused.getByRole("button",{name:"Refresh queue"}).press("Enter");
      await expect(focused.getByLabel("Report period")).toHaveValue("monthly");
      expect(lookups).toEqual([]);
      expect(await focused.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    }finally{await focused.close();}
    await page.getByRole("button",{name:"Refresh checks"}).click();
    await expect(page.getByText("Events · 3 pending")).toHaveCount(0);
    await expect(page.getByRole("heading",{name:"Operations",exact:true})).toBeVisible();
    await expect(page.locator("article.panel")).toHaveCount(5);
    await page.getByText("Operator inbox",{exact:false}).press("Enter");
    await page.getByRole("button",{name:"Weekly",exact:true}).press("Enter");
    await expect(page.getByText(/last 168 hours/)).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.getByRole("heading",{name:"Sample 1",exact:true}).getByRole("link").click();
    await expect(page.getByText("Reporting window · Only older data delivered")).toBeVisible();
    await page.getByText("Reporting window · Only older data delivered").press("Enter");
    await expect(page.getByText(/Monitoring from/)).toContainText("No pending checks");
    const start=await page.getByLabel("Check earlier periods from").getAttribute("max");
    await page.getByLabel("Check earlier periods from").fill(start);
    await page.getByRole("button",{name:"Queue history check"}).press("Enter");
    await expect(page.getByText(/All queued checks have finished/)).toBeVisible();
    await page.getByRole("button",{name:"Refresh queue"}).press("Enter");
    await expect(page.getByText(/All queued checks have finished/)).toHaveCount(0);
    const draft=page.getByLabel("Minimum rows");
    await draft.fill("88");
    const simulate=async(status,rows,missing=[])=>{
      await page.route("**/quality/rules",async route=>{
        const response=await route.fetch();
        const [rule]=await response.json();
        await route.fulfill({response,json:[{...rule,latest:{...rule.latest,status,rows,missing}}]});
      },{times:1});
      await page.getByRole("button",{name:"Refresh queue"}).press("Enter");
      await expect(page.locator(".window-period")).toContainText(rows+" of 1");
      await expect(draft).toHaveValue("88");
    };
    await simulate("complete",63);
    await expect(page.getByText("Reporting window · Complete")).toBeVisible();
    await simulate("missing_groups",62,["North"]);
    await expect(page.locator(".missing-groups")).toContainText("North");
    await simulate("complete",64);
    await expect(page.locator(".missing-groups")).toBeHidden();
    await page.getByText("Reconcile batches and inspect receipts").click();
    await page.getByText("Reconcile a delivery",{exact:true}).click();
    await page.getByLabel("Batch IDs").fill(deliveryId+" "+deliveryId);
    await page.getByLabel("Source rows").fill("26");
    await page.getByRole("button",{name:"Check receipts"}).click();
    await expect(page.getByText(/Counts match/)).toBeVisible();
    await expect(page.locator("output").filter({hasText:"Counts match"})).toContainText("sample-collector");
    await page.getByLabel("Source rows").fill("900");
    await expect(page.getByText("Inputs changed. Check receipts again.")).toBeVisible();
    await expect(page.getByText(/Counts match/)).toHaveCount(0);
    await page.getByLabel("Batch IDs").fill(deliveryId+" "+overlapId);
    await page.getByLabel("Source rows").fill("52");
    await page.getByLabel("Distinct source keys").fill("26");
    await page.getByRole("button",{name:"Check receipts"}).click();
    await expect(page.getByText(/Review needed · 2 of 2/)).toContainText("26 of 26 distinct keys · 26 repeated rows");
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.getByRole("button",{name:"Menu",exact:true}).press("Enter");
    await page.getByRole("link",{name:"Integrations",exact:true}).click();
    const download=page.waitForEvent("download");
    await page.getByRole("button",{name:"Writer instructions"}).click();
    const contract=JSON.parse(readFileSync(await (await download).path(),"utf8"));
    expect(contract.datasets.map(d=>d.key)).toEqual(["events"]);
    expect(contract.datasets[0].fields[0].key).toBe("quantity");
    await page.goto(origin+"/sample-1/overview/setup");
    await page.getByText(/Operator checklist/).click();
    const proof=page.getByLabel("Batch ID for Events");
    await expect(page.getByRole("link",{name:"Reporting · monthly"})).toHaveAttribute("href",/\/window$/);
    expect(await proof.evaluate(el=>el.clientWidth>=el.closest("form").clientWidth*0.9)).toBe(true);
    const verified=page.getByRole("status").filter({hasText:"Writer receipts verified this visit"});
    await expect(verified).toContainText("0 of 1");
    await proof.fill(deliveryId);
    await page.getByRole("button",{name:"Verify writer receipt"}).click();
    await expect(page.getByText(/Confirmed · sample-collector/)).toBeVisible();
    await expect(verified).toContainText("1 of 1");
    await page.getByRole("button",{name:"Verify writer receipt"}).click();
    await expect(page.getByText(/Confirmed · sample-collector/)).toBeVisible();
    await expect(verified).toContainText("1 of 1");
    await proof.fill(randomUUID());
    await expect(verified).toContainText("0 of 1");
    await proof.fill(deliveryId);
    await page.getByRole("button",{name:"Verify writer receipt"}).click();
    await expect(verified).toContainText("1 of 1");
    await page.getByRole("button",{name:"Refresh progress"}).click();
    await expect(proof).toHaveValue("");
    if(!await proof.evaluate(el=>el.closest("details").open))await page.getByText(/Operator checklist/).click();
    await expect(verified).toContainText("0 of 1");
    await expect(page.getByText(/Confirmed · sample-collector/)).toHaveCount(0);
    await proof.fill(deliveryId);
    const update=await fetch(origin+"/api/v1/projects/"+contract.project+"/datasets/"+contract.datasets[0].id+"/schema-versions",{
      method:"POST",headers:{authorization:"Bearer "+owner,"content-type":"application/json","if-match":"1"},
      body:JSON.stringify({key:"notes",name:"Notes",type:"text",required:false,keyPart:false})});
    expect(update.status).toBe(200);
    await page.getByRole("button",{name:"Verify writer receipt"}).click();
    await expect(page.getByText(/Submitted schema v1 · Current v2.*Validate a new batch/)).toBeVisible();
    await expect(verified).toContainText("0 of 1");
    await proof.fill(randomUUID());
    await expect(page.getByText(/Confirmed · sample-collector/)).toHaveCount(0);
    await page.getByRole("button",{name:"Verify writer receipt"}).click();
    await expect(page.getByText(/Could not verify this batch/)).toBeVisible();
    await page.goto(origin);
    await page.getByRole("button",{name:"Operations",exact:true}).press("Enter");
    await page.getByText("Operator inbox",{exact:false}).press("Enter");
    await page.getByRole("link",{name:"All rejected imports"}).press("Enter");
    await expect(page.getByRole("columnheader",{name:"Rejected only"})).toBeVisible();
    await expect(page.locator("details.receipt").nth(10)).toBeAttached();
    await page.goBack();
    await page.getByRole("button",{name:"Operations",exact:true}).press("Enter");
    await page.getByText("Operator inbox",{exact:false}).press("Enter");
    await page.getByRole("link",{name:/Sample 1 · Events · old observations/}).press("Enter");
    await expect(page.locator(".quality-card")).toHaveCount(1);
    await expect(page.getByText(/Month starting/)).toBeVisible();
  });
});

test("a reporting revision conflict preserves the draft through review, reapply and disable",async({page})=>{
  await isolated(async({origin,sql,token})=>{
    sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
    const headers={authorization:"Bearer "+await token("owner"),"content-type":"application/json"};
    const project=sql("select project_id from projects where slug='engineering'");
    const root=origin+"/api/v1/projects/"+project;
    const [feed]=await (await fetch(root+"/datasets",{headers})).json();
    const url=root+"/quality/rules/"+feed.id;
    const update=async(revision,minimumRows,period="daily")=>{
      const response=await fetch(url,{headers:{...headers,"if-match":String(revision)},method:"PUT",
        body:JSON.stringify({period,minimumRows,graceHours:0,groupField:null,groups:[]})});
      expect(response.status).toBe(200);
      return (await response.json()).revision;
    };
    const first=await update(1,1);
    await page.goto(origin);
    for(const name of ["Sign in","owner"])await page.getByRole("link",{name,exact:true}).click();
    await page.waitForURL(origin+"/");
    await page.goto(origin+"/engineering/health");
    const editor=page.locator("details.quality-rule").first();
    await editor.locator("summary").click();
    const minimum=editor.getByLabel("Minimum rows");
    const button=name=>editor.getByRole("button",{name,exact:true});
    await minimum.fill("88");
    const second=await update(first,5);
    await button("Refresh queue").press("Enter");
    await expect(editor.getByRole("alert")).toContainText("Another session changed");
    await expect(minimum).toHaveValue("88");
    await expect(button("Refresh queue")).toBeFocused();
    await expect(button("Save reporting rule")).toBeDisabled();
    await button("Keep my draft").click();
    await expect(minimum).toHaveValue("88");
    const applied=page.waitForResponse(r=>r.url()===url&&r.request().method()==="PUT");
    await button("Save reporting rule").click();
    const result=await (await applied).json();
    expect(result.rule.minimumRows).toBe(88);
    expect(result.revision).toBe(second+1);
    await expect(editor.locator(".window-period")).toContainText("of 88");
    await minimum.fill("33");
    await update(result.revision,1,"off");
    await button("Save reporting rule").click();
    await expect(editor.getByRole("alert")).toContainText("Another session changed");
    await expect(minimum).toHaveValue("33");
    await button("Use saved settings").click();
    await expect(editor.getByLabel("Report period")).toHaveValue("off");
    await expect(button("Refresh queue")).toHaveCount(0);
  });
});

test("a verified transfer never signals local backup coverage",async({page})=>{
  await isolated(async({origin,sql})=>{
    sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
    const source=randomUUID();
    sql("insert into project_jobs(id,project_id,owner_id,operation,input_revision,stage,options,result,progress,verified_at,expires_at) "+
      "select gen_random_uuid(),project_id,id,'backup',3,'complete',jsonb_build_object('foreign','"+source+"'::text),"+
      "jsonb_build_object('source','"+source+"'::text,'cutoff',now()),100,now(),now()+interval '30 days' "+
      "from projects cross join users where slug='engineering' and portal");
    await page.goto(origin);
    for(const name of ["Sign in","owner"])await page.getByRole("link",{name,exact:true}).click();
    await page.getByRole("button",{name:"Operations",exact:true}).press("Enter");
    const warning="No verified local full backup";
    await expect(page.locator('a[href="/engineering/backups"]')).toHaveText(warning);
    await page.goto(origin+"/engineering/overview/setup");
    await page.getByText(/Operator checklist/).click();
    await expect(page.getByText(/Check recovery · No verified local full backup/)).toBeVisible();
    await page.goto(origin+"/engineering/backups");
    await expect(page.getByText(warning)).toBeVisible();
    await page.getByText("Coverage and exclusions").first().press("Enter");
    await expect(page.getByText(/Imported ·/).first()).toBeVisible();
    // An independent installation can have the same project ID as this one.
    sql("update project_jobs set result=jsonb_build_object('source',project_id,'cutoff',now()),"+
      "options=jsonb_build_object('foreign',project_id) where options->>'foreign'='"+source+"'");
    await page.reload();
    await expect(page.getByText(warning)).toBeVisible();
    const details=page.getByText("Coverage and exclusions").first();
    if(!await details.locator("..").evaluate(el=>el.open))await details.press("Enter");
    await expect(page.getByText(/Imported ·/).first()).toBeVisible();
  });
});

test("a manual correction stays with its rejected receipt and destination",async({page})=>{
  await isolated(async({origin,sql,token})=>{
    sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
    const admin=sql("select id from users where subject='owner'");
    const owner=await token("owner");
    async function create(path,data,status=201){
      const response=await fetch(origin+"/api/v1/projects"+path,{method:"POST",
        headers:{authorization:"Bearer "+owner,"content-type":"application/json"},body:JSON.stringify(data)});
      expect(response.status,path).toBe(status);
      return response.json();
    }
    const project=await create("",{admin,name:"Sample repair",slug:"sample-repair"});
    const base="/"+project.id+"/datasets";
    const feed=n=>create(base,{key:"feed_"+n,name:"Feed "+n,grain:"instant",timeZone:"UTC",
      fields:[{key:"quantity",name:"Quantity",type:"number",required:true,keyPart:false}]});
    const first=await feed(0),last=await feed(9);
    await create(base,{key:"other",name:"Feed 9",grain:"instant",timeZone:"UTC",
      fields:[{key:"quantity",name:"Quantity",type:"number",required:true,keyPart:false}]});
    const rows=Array.from({length:26},(_,i)=>({observedAt:new Date(Date.UTC(2026,0,i+1)).toISOString(),quantity:1}));
    const path=base+"/"+last.id+"/imports";
    await create(path,{mode:"upsert",batchId:randomUUID(),schemaVersion:1,rows},200);
    const batchId=randomUUID();
    await create(base+"/"+last.id+"/imports",{mode:"upsert",batchId,schemaVersion:1,
      rows:[{observedAt:"2026-01-01T00:00:00Z",quantity:"bad"}]},422);
    const button=name=>page.getByRole("button",{name,exact:true});
    await page.goto(origin);
    for(const name of ["Sign in","owner"])await page.getByRole("link",{name,exact:true}).click();
    const prefix=origin+"/sample-repair/";
    await page.goto(prefix+"deliveries");
    const workflow=page.getByLabel("Workflow");
    await expect(page.locator(".migration-help")).toBeHidden();
    await workflow.selectOption(first.id);
    await expect(page.locator(".migration-help")).toBeVisible();
    await workflow.selectOption("");
    await expect(page.locator(".migration-help")).toBeHidden();
    await expect(page.locator(".delivery-help")).toBeVisible();
    const destination=page.getByLabel("Destination dataset");
    await destination.selectOption(first.id);
    const file=page.locator("input[type=file]");
    await file.setInputFiles({name:"sample.csv",mimeType:"text/csv",buffer:Buffer.from("observedAt,quantity\n")});
    await destination.selectOption(last.id);
    expect(await file.evaluate(e=>e.files.length)).toBe(0);
    await page.goto(prefix+"deliveries/"+last.id);
    await expect(destination.locator("option")).toHaveCount(1);
    await expect(destination).toHaveValue(last.id);
    await expect(workflow).toHaveCount(0);
    await expect(page.getByText(/Destination · Sample repair .*feed_9 · v1/)).toBeVisible();
    await page.getByRole("link",{name:"Start a separate import or migration"}).click();
    await expect(workflow).toBeVisible();
    await page.goto(prefix+"datasets/"+last.id+"/"+batchId);
    await page.locator("details.receipt summary").press("Enter");
    await button("Review manual import options").press("Enter");
    await expect(page.getByLabel("Destination dataset")).toHaveValue(last.id);
    await expect(page.locator("select[name=target] option")).toHaveCount(1);
    await page.setViewportSize({width:360,height:800});
    const preview=async()=>{
      await page.locator("input[type=file]").setInputFiles({name:"repair.csv",mimeType:"text/csv",
        buffer:Buffer.from("observedAt,quantity\n"+rows.map((r,i)=>r.observedAt+","+(i?1:8)).join("\n")+"\n")});
      await button("Map columns").click();
      await button("Validate file").click();
    };
    await preview();
    await expect(page.getByText("0 new · 1 changed · 25 unchanged")).toBeVisible();
    await expect(page.getByText("Rejected batch "+batchId)).toBeVisible();
    await button("Stage rows").click();
    await expect(button("Apply validated rows")).toBeVisible();
    await page.reload();
    page.once("dialog",async dialog=>{
      expect(dialog.message()).toContain("Sample repair / Feed 9");
      expect(dialog.message()).toContain(batchId);
      await dialog.accept();
    });
    await button("Apply validated rows").click();
    await expect(page.getByText(/file · complete/)).toBeVisible();
    expect(sql(`select count(*) from observations where dataset_id='${first.id}'`)).toBe("0");
    expect(sql(`select count(*) from observations where dataset_id='${last.id}'`)).toBe("26");
    const stamp=()=>sql(`select last_imported_at,last_changed_at from datasets where id='${last.id}'`);
    const changedAt=stamp();
    const checkFile=async(unchanged)=>{
      const job=sql(`select batch_id from import_batches where dataset_id='${last.id}'
        and receipt->>'Channel'='file' order by at desc limit 1`);
      const result=await create(path+"/reconcile",[job],200);
      expect(result.acceptedRows).toBe(26);
      expect(result.receipts[0].unchanged).toBe(unchanged);
      expect(result.distinctKeys).toBeNull();
    };
    await checkFile(25);
    await preview();
    await expect(page.getByText("0 new · 0 changed · 26 unchanged")).toBeVisible();
    await button("Stage rows").click();
    page.once("dialog",dialog=>dialog.accept());
    await button("Apply validated rows").click();
    await expect(page.getByText(/file · complete/)).toHaveCount(2);
    expect(stamp()).toBe(changedAt);
    await checkFile(26);
    const version=await fetch(origin+"/api/v1/projects"+base+"/"+last.id+"/schema-versions",{
      method:"POST",headers:{authorization:"Bearer "+owner,"content-type":"application/json","if-match":"1"},
      body:JSON.stringify({key:"notes",name:"Notes",type:"text",required:false,keyPart:false})});
    expect(version.status).toBe(200);
    await page.goto(prefix+"datasets/"+last.id+"/"+batchId);
    await page.locator("details.receipt summary").press("Enter");
    await expect(page.getByText("Submitted with v1 · Current schema v2")).toBeVisible();
    await button("Review manual import options").press("Enter");
    await expect(page.getByText(/Review the mapping for current schema v2/)).toBeVisible();
    for(const route of [first.id+"/"+batchId+"_1",last.id+"/"+batchId+"_1",randomUUID()]){
      await page.goto(prefix+"deliveries/"+route);
      await expect(page.getByText(/destination or receipt is unavailable/)).toBeVisible();
      await expect(button("Map columns")).toHaveCount(0);
    }
  });
});
