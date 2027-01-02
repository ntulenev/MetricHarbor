import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {isolated,withDatabase} from "../build/isolated.mjs";
import {writerContract} from "../client/writer-contract.js";
import {reviewValidation,reviewReceipt} from "../examples/writer-decision.mjs";
import {starterPlan} from "../client/starter-design.js";
import {randomUUID} from "node:crypto";
import {Client} from "@modelcontextprotocol/sdk/client/index.js";
import {StreamableHTTPClientTransport} from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import {chromium} from "@playwright/test";
import assert from "node:assert/strict";

// A different identity for each synthetic project lead, plus a shared read-only member.
process.env.HARBOR_DISTINCT="1";
process.env.HARBOR_PROBE="synthetic-review";
await isolated(async({origin,sql,token,restart,container,env,stop})=>{
  const root=origin+"/api/v1";
  async function send(jwt,path,body,status=200,rev,method=body?"POST":"GET"){
    const headers={authorization:"Bearer "+jwt,"content-type":"application/json",
      ...(rev?{"if-match":String(rev)}:{})};
    const response=await fetch(root+path,{method,headers,body:JSON.stringify(body)});
    const result=await response.json().catch(()=>({}));
    if(status===null)return [response.status,result];
    assert.equal(response.status,status,method+" "+path+" "+response.status+" "+JSON.stringify(result).slice(0,200));
    return result;
  }
  const owner=await token("owner"), reader=await token("reader");
  await send(owner,"/me");
  const viewer=(await send(reader,"/me")).account.id;
  const projects=[];
  const now=new Date();
  const end=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1);
  const day=86400000;
  const iso=n=>new Date(n).toISOString();
  const dates={from:iso(end-90*day).slice(0,10),to:iso(end).slice(0,10)};
  const request=(selections,extra={})=>({...dates,selections,disjoint:true,...extra});
  const mcp=async(subject,run)=>{
    const client=new Client({name:"sample-agent",version:"1.0.0"});
    await client.connect(new StreamableHTTPClientTransport(new URL("/mcp/admin",origin),{
      requestInit:{headers:{Authorization:"Bearer "+await token(subject,"mcp/admin")}}}));
    try {return await run(async(name,args)=>{
      const result=await client.callTool({name,arguments:args});
      return result.structuredContent;
    });}finally{await client.close();}
  };
  const upload=rows=>({mode:"upsert",batchId:randomUUID(),rows,schemaVersion:1});
  async function publish(p,ds,key,name,unit,agg="sum"){
    const {lead,path}=p;
    const metric=await send(lead,path+"/metrics",{key,name,unit,aggregation:agg,
      description:"Regional events",owner:"Lead",datasetId:ds.id,valueField:"quantity",precision:2,dimensions:["group_name"]},201);
    const plan=starterPlan(metric,{name:"Review "+name,dimension:ds.fields[0].id,...dates},randomUUID());
    const {audienceRevision}=await send(lead,path+"/dashboards/templates/preview",plan);
    const {dashboard}=await send(lead,path+"/dashboards/templates/apply",plan,200,audienceRevision);
    await send(lead,path+"/dashboards/"+dashboard.id+"/publish?audienceRevision="+audienceRevision,{},200,dashboard.revision);
    return {project:p.id,key,version:1,dashboard:dashboard.id};
  }
  for(let i=0;i<5;i++){
    const lead=await token("reader-"+i),subject="synthetic-collector-"+i;
    const admin=(await send(lead,"/me")).account.id;
    const created=await send(owner,"/projects",{admin,slug:"region-"+i,name:"Region "+i},201);
    const id=created.id,path="/projects/"+id;
    await send(lead,path+"/members/"+viewer,{role:"viewer"},200,created.revision,"PUT");
    const writer=await token(subject);
    const sets=[];
    for(let n=0;n<12;n++){
      sets.push(await send(lead,path+"/datasets",{key:"events_"+n,name:"Feed "+n,timeZone:"UTC",grain:"instant",fields:[
        {key:"group_name",name:"Team",type:"text",required:true,keyPart:true},
        {key:"quantity",name:"Quantity",type:"number",required:n!==0,keyPart:false},
        {key:"notes",name:"Notes",type:"text",required:false,keyPart:false}]},201));
    }
    const grant=await send(lead,path+"/integrations",{subject,profile:"writer",
      datasets:sets.map(d=>d.id),expires:iso(now.getTime()+day*6)},201);
    const kit=writerContract(created,grant,sets,origin);
    const p={lead,path,writer,subject,id,sets,admin};
    projects.push(p);
    for(const n of sets.keys()){
      await send(lead,path+"/workspace/expect/"+randomUUID(),{owner:admin,hours:0,dataset:sets[n].id});
      await send(lead,path+"/quality/rules/"+sets[n].id,{period:"monthly",graceBusinessDays:0,
        graceHours:0,minimumRows:1,groupField:"group_name",groups:n===0?["First","Second"]:["First"]},200,1,"PUT");
    }
    // Each run alternates REST and MCP for a daily, monthly and ten auxiliary feeds.
    await mcp(subject,async tool=>{
      for(let n=0;n<sets.length;n++){
        const d=sets[n],dpath=path+"/datasets/"+d.id;
        const rows=Array.from({length:n===0?180:n===1?24:173},(_,j)=>({
          quantity:i+1,
          observedAt:n===1?iso(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-24+j,4,8)):iso(end-90*day+Math.floor(j/2)*day+3600000),
          group_name:n===1||j%2===0?"First":"Second"}));
        // Keep the 900 total with a loss on day one and an equal offset on day two.
        if(i===4&&n===0){
          rows[0].quantity=rows[1].quantity=-5;
          rows[2].quantity=rows[3].quantity=15;
        }
        if(n===9)for(const row of rows)row.notes=null;
        const batch=upload(rows);
        const plan={projectId:id,datasetId:d.id,schemaVersion:1,batchId:batch.batchId,sourceRows:rows.length,
          distinctKeys:rows.length,inserts:rows.length,updates:0,transport:n%2===0?"rest":"mcp",mode:"upsert"};
        if(n===0){p.batch=batch;p.delivery=dpath+"/imports"}
        if(n%2===0){
          const validation=await send(writer,dpath+"/imports/validate",batch);
          assert.equal(validation.inserted,rows.length);
          assert.deepEqual(reviewValidation(kit,plan,validation),{action:"submit"});
          const receipt=await send(writer,dpath+"/imports",batch);
          assert.equal(receipt.inserted,rows.length);
          assert.deepEqual(reviewReceipt(kit,plan,receipt),{action:"counts_match"});
          assert.deepEqual(await send(writer,dpath+"/imports",batch),receipt);
        }else{
          const args={projectId:id,datasetId:d.id,schemaVersion:1,batchId:batch.batchId,rows};
          const dry=await tool("validate_batch",args);
          assert.equal(dry.inserted,rows.length,JSON.stringify(dry).slice(0,180));
          assert.deepEqual(reviewValidation(kit,plan,dry),{action:"submit"});
          const receipt=await tool("upsert_rows",args);
          assert.equal(receipt.inserted,rows.length);
          assert.deepEqual(reviewReceipt(kit,plan,receipt),{action:"counts_match"});
          assert.deepEqual(await tool("get_import_status",{projectId:id,datasetId:d.id,batchId:batch.batchId}),receipt);
        }
        if(i===0&&n<2){
          const malformed=rows.map(row=>({...row,observedAt:row.observedAt.replace(".000Z",".Z")}));
          assert.notEqual(malformed[0].observedAt,rows[0].observedAt);
          const invalid=await send(writer,dpath+"/imports/validate",{...batch,rows:malformed},422);
          assert.equal(invalid.code,"invalid_field_type");
          const args={projectId:id,datasetId:d.id,schemaVersion:1,batchId:batch.batchId};
          assert.equal((await tool("validate_batch",{...args,rows:malformed})).code,"invalid_field_type");
          assert.equal((await tool("get_import_status",{projectId:id,datasetId:d.id,batchId:batch.batchId})).status,"accepted");
          const replay=await send(writer,dpath+"/imports/validate",batch);
          assert.equal(replay.status,"valid");
          assert.deepEqual(reviewValidation(kit,plan,replay),{action:"check_status"});
          assert.equal(replay.validationBasis,"receipt");
          assert.equal(replay.currentSchemaVersion,1);
          const fresh=await send(writer,dpath+"/imports/validate",{...batch,batchId:randomUUID()});
          assert.equal(fresh.validationBasis,"forecast");
          assert.equal(fresh.unchanged,rows.length);
        }
        if(i===0&&(n===8||n===9)){
          // Cross transports with opposite missing-value encodings. Identical IDs remain strict.
          const swapped=rows.map(({observedAt,quantity,group_name})=>
            ({observedAt,quantity,group_name,...(n===8?{notes:null}:{})}));
          const next=upload(swapped);
          const args={projectId:id,datasetId:d.id,schemaVersion:1,batchId:next.batchId,rows:swapped};
          const receipt=n===8?await tool("upsert_rows",args):await send(writer,dpath+"/imports",next);
          assert.deepEqual([receipt.updated,receipt.unchanged],[0,rows.length]);
          const conflict=await send(writer,dpath+"/imports",{...next,rows},409);
          assert.equal(conflict.code,"batch_conflict");
          const one=upload(swapped.map((r,j)=>j===0?{...r,notes:""}:r));
          assert.equal((await send(writer,dpath+"/imports/validate",one)).updated,1);
        }
      }
    });
    const check=await send(lead,path+"/quality/check",{});
    const status=check.map(r=>r.latest.status);
    const health=await send(lead,path+"/workspace/health");
    p.pin=await publish(p,sets[0],"volume","Daily volume","items");
    p.month=await publish(p,sets[1],"month","Monthly volume","items");
    assert.deepEqual(status,Array(12).fill("complete"));
    assert.ok(health.datasets.every(d=>d.owner_id===admin&&d.hours===null&&!d.overdue));
    assert.equal(health.datasets.length,12);
  }
  const counts=sql("select count(*) from observations group by project_id order by 1");
  console.log("OBSERVATIONS",counts.split(/\s+/));
  assert.deepEqual(counts.split(/\s+/),Array(5).fill("1934"));
  const pins=projects.map(p=>p.pin);
  const compare=async(list,extra={})=>send(reader,"/portfolio/read",request(list,extra));
  for(const body of [request(pins,{filters:{group_name:"Second"}}),
    request([{...pins[0],filters:{group_name:"First"}}])]){
    const error=await send(reader,"/portfolio/read",body,400);
    assert.equal(error.code,"invalid_request");
  }
  const initialRead=await compare(pins);
  assert.equal(initialRead.combined.reason,"quality");
  assert.ok(initialRead.rows.every(r=>r.qualityState==="unchecked"&&!r.qualityVerified));
  const extend=async(p,set,revision)=>{
    const url=p.path+"/quality/rules/"+p.sets[set].id+"/history?from="+dates.from;
    await send(reader,url,{},403,revision);
    await send(p.lead,url,{},412,revision+1);
    assert.ok(await send(p.lead,url,{},200,revision)>0);
    assert.equal(await send(p.lead,url,{},200,revision),0);
  };
  for(const p of projects){
    for(const set of [0,1])await extend(p,set,2);
    await send(p.lead,p.path+"/quality/check",{});
  }
  const before=await compare(pins);
  assert.deepEqual(before.rows.map(r=>r.total.points[0]?.exactValue),["180","360","540","720","900"]);
  assert.equal((await send(owner,"/portfolio")).length,0);
  for(const [i,p] of projects.entries()){
    const neighbor=projects[(i+1)%5];
    assert.deepEqual((await send(p.lead,"/portfolio")).map(r=>r.id),[p.id]);
    await send(p.lead,neighbor.path+"/workspace/health",undefined,404);
    await send(p.writer,neighbor.delivery+"/validate",upload(neighbor.batch.rows.slice(0,1)),404);
    const denied=await mcp(p.subject,tool=>tool("get_dataset_schema",{projectId:neighbor.id,datasetId:neighbor.sets[0].id}));
    assert.ok(denied.code==="not_found"||denied.code==="forbidden",JSON.stringify(denied).slice(0,160));
  }
  console.log("PASS isolated leads and writers in 5 projects through REST and MCP");
  const [a]=projects;
  assert.equal(before.combined.reading.exactValue,"2700");
  assert.equal((await compare(projects.map(p=>p.month))).combined.reason,"coverage");
  // A verified row count does not prove that every group delivered a value.
  const firstObservation=a.batch.rows[0];
  const replaceFirst=async row=>{
    await send(a.writer,a.delivery,upload([row]));
    await send(a.lead,a.path+"/quality/check",{});
    return compare(pins);
  };
  const partial=await replaceFirst({...firstObservation,quantity:null});
  assert.equal(partial.rows[0].qualityState,"verified");
  assert.equal(partial.rows[0].missingInputs,true);
  assert.equal(partial.rows[0].days.points[0].missingSummand,true);
  assert.ok(!partial.rows[0].days.points[1].missingSummand);
  assert.equal(partial.rows[0].total.points[0].exactValue,"179");
  assert.equal(partial.combined.reason,"missing_inputs");
  assert.equal(partial.combined.reading,null);
  assert.equal((await replaceFirst({...firstObservation,quantity:0})).combined.reading.exactValue,"2699");
  assert.equal((await replaceFirst(firstObservation)).combined.reading.exactValue,"2700");
  const rule=await send(a.lead,a.path+"/quality/rules/"+a.sets[0].id,{
    period:"monthly",graceBusinessDays:0,graceHours:0,minimumRows:1,
    groupField:"group_name",groups:["First","Second","Third"]},200,2,"PUT");
  assert.equal(rule.latest.status,"missing_groups");
  const affected=await compare(pins);
  assert.equal(affected.combined.reason,"quality");
  assert.equal(affected.combined.reading,null);
  assert.deepEqual(affected.rows.map(r=>r.qualityVerified),[false,true,true,true,true]);
  assert.ok(!JSON.stringify(affected).includes("Third"));
  const earlier=await compare(pins,{to:rule.latest.window.start});
  assert.equal(earlier.combined.reason,"quality");
  assert.equal(earlier.rows[0].qualityState,"unchecked");
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:360,height:800}});
    const errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    await page.goto(origin);
    for(const name of ["Sign in","reader"])await page.getByRole("link",{name,exact:true}).click();
    await page.getByRole("button",{name:"Project portfolio",exact:true}).press("Enter");
    for(let i=0;i<projects.length;i++){
      const label="Region "+i;
      await page.getByRole("checkbox",{name:label,exact:true}).press("Space");
      const select=page.getByLabel("Metric for "+label);
      await select.waitFor();
      assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute("type")),"checkbox");
      const option=await select.locator("option").filter({hasText:"volume v1"}).first().getAttribute("value");
      await select.selectOption(option);
    }
    await page.getByLabel("From",{exact:true}).fill(dates.from);
    await page.getByLabel("Until (exclusive)").fill(dates.to);
    await page.getByRole("checkbox",{name:/Combine where supported/}).check();
    await page.getByRole("button",{name:"Compare readings"}).press("Enter");
    const readings=page.locator("#portfolio-readings");
    await readings.getByText(/Provisional/).waitFor();
    assert.match(await readings.innerText(),/required delivery check is incomplete/);
    assert.match(await readings.innerText(),/Ask the project lead to review/);
    assert.doesNotMatch(await readings.innerText(),/Combined reading|Third|Shorten the range|Open Quality inbox/);
    await page.getByText(/Daily trend/).last().press("Enter");
    const trend=page.getByRole("region",{name:"Region 4 daily values"});
    await trend.waitFor();
    assert.match(await trend.innerText(),/-10/);
    const offsets=await trend.locator(".trend-track i").evaluateAll(items=>items.slice(0,2).map(item=>{
      const track=item.parentElement.getBoundingClientRect();
      const mark=item.getBoundingClientRect();
      const origin=track.left+track.width/2;
      return [mark.left-origin,mark.right-origin];
    }));
    assert.ok(offsets[0][0]<0&&Math.abs(offsets[0][1])<1);
    assert.ok(Math.abs(offsets[1][0])<1&&offsets[1][1]>0);
    await page.setViewportSize({width:320,height:710});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const chooseMonthly=async i=>{
      const select=page.getByLabel("Metric for Region "+i);
      await select.selectOption(await select.locator("option").filter({hasText:"month v1"}).first().getAttribute("value"));
    };
    const checkPins=async expected=>{
      const request=page.waitForRequest(r=>r.url().endsWith("/portfolio/read"));
      await page.getByRole("button",{name:"Compare readings"}).press("Enter");
      assert.deepEqual((await request).postDataJSON().selections,expected);
      await readings.waitFor();
    };
    await chooseMonthly(0);
    await checkPins([a.month,...pins.slice(1)]);
    await readings.getByText(/Daily trend/).first().press("Enter");
    const monthly=page.getByRole("region",{name:"Region 0 daily values"});
    await monthly.waitFor();
    assert.ok(await monthly.locator(".trend-missing").count()>=2);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    for(const i of [0,2]){
      if(i===2)await chooseMonthly(i);
      await page.getByRole("checkbox",{name:"Region "+i,exact:true}).press("Space");
      const next=page.getByLabel("Metric for Region "+(i+1));
      assert.match(await next.evaluate(s=>s.selectedOptions[0].textContent),/Daily volume/);
      assert.match(await next.locator("..").locator(".portfolio-pin").textContent(),/Daily volume/);
      await checkPins(pins.filter((_,index)=>index!==0&&(i!==2||index!==2)));
      assert.match(await readings.locator("article").first().innerText(),/Daily volume[\s\S]*360 items/);
      await page.setViewportSize({width:1280,height:840});
    }
    await page.getByRole("checkbox",{name:"Region 0",exact:true}).press("Space");
    await chooseMonthly(0);
    await page.getByRole("button",{name:"Refresh membership"}).press("Enter");
    await checkPins([pins[1],pins[3],pins[4],a.month]);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
  await restart(false);
  assert.equal((await compare(pins)).combined.reason,"quality");
  await send(a.writer,a.delivery,upload([{...a.batch.rows.at(-1),quantity:3,group_name:"Third"}]));
  await send(a.lead,a.path+"/quality/check",{});
  assert.equal((await compare(pins)).rows[0].qualityState,"unchecked");
  await extend(a,0,3);
  await send(a.lead,a.path+"/quality/check",{});
  assert.equal((await compare(pins)).rows[0].qualityState,"incomplete");
  await send(a.lead,a.path+"/quality/rules/"+a.sets[0].id,{
    period:"monthly",graceBusinessDays:0,graceHours:0,minimumRows:1,
    groupField:"group_name",groups:["First","Second"]},200,3,"PUT");
  await extend(a,0,4);
  await send(a.lead,a.path+"/quality/check",{});
  assert.equal((await compare(pins)).combined.reading.exactValue,"2703");
  console.log("Reporting window, reader privacy, restart and verified repair passed");
  const original=await send(a.writer,a.delivery+"/validate",a.batch);
  assert.deepEqual([original.status,original.inserted],["valid",180]);
  const duplicate=upload(a.batch.rows.slice(0,20));
  const unchanged=await send(a.writer,a.delivery,duplicate);
  assert.deepEqual([unchanged.updated,unchanged.unchanged],[0,20]);
  const run=async()=>send(a.lead,a.delivery+"/reconcile",[a.batch.batchId,duplicate.batchId]);
  const totals=await run();
  assert.deepEqual([totals.acceptedRows,totals.distinctKeys],[200,180]);
  const change=count=>upload(a.batch.rows.map((r,j)=>j<count?{...r,quantity:8}:r));
  const blocked=change(26);
  for(const path of [a.delivery+"/validate",a.delivery])
    assert.equal((await send(a.writer,path,blocked,409)).code,"review_required");
  assert.equal((await send(a.writer,a.delivery+"/validate",change(25))).updated,25);
  await mcp(a.subject,async tool=>{
    for(const count of [0,1]){
      const {batchId,rows}=change(count);
      const args={projectId:a.id,datasetId:a.sets[0].id,schemaVersion:1,batchId,rows};
      for(const name of ["validate_batch","upsert_rows","validate_batch"]){
        const result=await tool(name,args);
        assert.deepEqual([result.updated,result.unchanged],[count,180-count]);
      }
    }
  });
  await send(a.lead,a.path+"/quality/check",{});
  assert.equal((await compare(pins)).combined.reading.exactValue,"2710");
  console.log("Snapshot refresh, writer review boundary, replay and overlapping keys passed");


  // A second disposable server receives the dump. Quarantine it before starting the restored host.
  const inventory=`select json_build_array(
    (select count(*) from projects),(select count(*) from datasets),(select count(*) from observations),
    (select count(*) from quality_rules),(select count(*) from memberships),
    (select count(*) from integration_grants where not revoked),
    (select count(*) from dashboards where published is not null),(select count(*) from import_batches))`;
  const initial=sql(inventory);
  assert.deepEqual(JSON.parse(initial),[5,60,9671,60,10,5,10,70]);
  console.log("source",initial);
  const old=env.Database__Connection;
  const archive=execFileSync("docker",["exec",container,"pg_dump","-U","postgres","-Fc","postgres"],
    {windowsHide:true,maxBuffer:32*1024*1024});
  await stop();
  try {
    await withDatabase(env.Identity__Issuer,async target=>{
      assert.notEqual(target.container,container);
      assert.match(target.port,/^\d+$/);
      assert.ok(!old.includes(";Port="+target.port+";"));
      target.sql("create database rehearsal");
      const read=input=>target.sql("\\connect rehearsal\n"+input);
      execFileSync("docker",["exec","-i",target.container,"pg_restore","-U","postgres","-d","rehearsal",
        "--exit-on-error","--single-transaction"],{windowsHide:true,input:archive});
      assert.equal(read(inventory),initial);
      console.log("restored",read(inventory));
      read("\\set restored_database rehearsal\n"+readFileSync("src/Persistence/Recovery/quarantine.sql","utf8"));
      const quarantined=JSON.parse(read(inventory));
      assert.deepEqual(quarantined,[5,60,9671,60,10,0,10,70]);
      console.log("quarantined",quarantined.join(", "));
      env.Database__Connection="Host=127.0.0.1;Port="+target.port+";Username=postgres;Database=rehearsal";
      try {
        await restart(false);
        for(const p of projects){
          const h=await send(p.lead,p.path+"/workspace/health");
          assert.equal(h.datasets.length,12);
          assert.ok(h.datasets.every(d=>d.owner_id===p.admin&&d.hours===null&&!d.overdue));
        }
        const after=await compare(pins);
        assert.equal(after.combined.reading.exactValue,"2710");
        const restored=await run();
        assert.deepEqual([restored.acceptedRows,restored.distinctKeys],[200,180]);
        assert.equal((await send(a.lead,a.delivery+"/"+blocked.batchId)).code,"review_required");
        for(const [index,p] of projects.entries()){
          assert.deepEqual((await send(p.lead,"/portfolio")).map(m=>m.id),[p.id]);
          const checks=await send(p.lead,p.path+"/quality/check",{});
          assert.deepEqual(checks.map(r=>r.latest.status),p.sets.map(()=>"complete"));
          const denied=await send(p.writer,p.delivery+"/validate",upload(p.batch.rows.slice(0,1)),null);
          console.log("after restore",index,"old writer",denied[0],denied[1].code);
          assert.equal(denied[0],404);
        }
        console.log("PASS restored reads and lead and writer separation",after.combined.reading.exactValue);

        // Only the restored copy changes. Fill any days since the end of the last full month.
        const p=projects[1], dataset=p.sets[0].id;
        const rules=p.path+"/quality/rules", rulePath=rules+"/"+dataset;
        const daily={period:"daily",graceBusinessDays:0,graceHours:0,minimumRows:1,groupField:null,groups:[]};
        const saved=await send(p.lead,rulePath,daily,200,2,"PUT");
        const last=Date.parse(saved.latest.window.start);
        const tail=[];
        for(let timestamp=end;timestamp<=last;timestamp+=day)
          tail.push({...p.batch.rows[0],observedAt:iso(timestamp+3600000)});
        if(tail.length){
          await send(p.lead,p.delivery,upload(tail));
          await send(p.lead,p.path+"/quality/check",{});
        }
        const from=iso(last-89*day).slice(0,10), to=iso(last+day).slice(0,10);
        const queue=()=>send(p.lead,rulePath+"/history?from="+from,{},200,saved.revision);
        const progress=async()=> (await send(p.lead,rules)).find(r=>r.dataset===dataset);
        assert.equal(await queue(),89);
        for(const count of [89,57,25,0]){
          if(count!==89)await send(p.lead,p.path+"/quality/check",{});
          const row=await progress();
          assert.deepEqual([row.latest.status,row.monitoredFrom,row.pendingPeriods],["complete",from,count]);
          const result=(await compare([p.pin],{from,to})).rows[0];
          assert.equal(result.qualityState,count?"pending":"verified");
          assert.equal(result.qualityVerified,count===0);
          assert.equal(result.pendingPeriods,undefined);
          assert.equal(await queue(),0);
        }
        const reset=await send(p.lead,rulePath,{...daily,minimumRows:2},200,saved.revision,"PUT");
        assert.equal((await progress()).monitoredFrom,reset.latest.window.start);
        assert.equal((await progress()).pendingPeriods,0);
        console.log("PASS historical queue 89, 57, 25, 0 and monitoring reset");

        // A monthly rule proves that each group appeared sometime in the month.
        // Lose one group's entire delivery for one day in the quarantined copy.
        const feed=projects[2], pair=[feed.pin,projects[3].pin];
        const rows=feed.path+"/datasets/"+feed.sets[0].id+"/rows";
        const missing=feed.batch.rows[81];
        const original=(await send(feed.lead,rows+"?limit=200")).find(row=>
          Date.parse(row.observedAt)===Date.parse(missing.observedAt)&&row.values.group_name.text===missing.group_name);
        assert.ok(original);
        await send(feed.lead,rows+"/"+original.id,undefined,200,original.revision,"DELETE");
        const checkFeed=()=>send(feed.lead,feed.path+"/quality/check",{});
        await checkFeed();
        const monthly=await compare(pair);
        assert.equal(monthly.rows[0].qualityState,"verified");
        assert.equal(monthly.combined.reading.exactValue,"1257");
        const dailyRule=await send(feed.lead,feed.path+"/quality/rules/"+feed.sets[0].id,
          {...daily,groupField:"group_name",groups:["First","Second"]},200,2,"PUT");
        await extend(feed,0,dailyRule.revision);
        for(let pass=0;pass<4;pass++)await checkFeed();
        const gap=await compare(pair);
        assert.equal(gap.rows[0].qualityVerified,false);
        assert.equal(gap.combined.reason,"quality");
        assert.equal(gap.combined.reading,null);
        await send(feed.lead,feed.delivery,upload([missing]));
        await checkFeed();
        const fixed=await compare(pair);
        assert.equal(fixed.rows[0].qualityState,"verified");
        assert.equal(fixed.combined.reading.exactValue,"1260");
        console.log("PASS missing daily team: monthly 1257, daily withheld, repaired 1260");
      }finally{await stop();}
    });
  }finally{
    env.Database__Connection=old;
    archive.fill(0);
    assert.equal(sql(inventory),initial);
    console.log("source inventory unchanged");
  }
});
