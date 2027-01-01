// Explicit operator rehearsal. Never imported by the routine unit or regression runner.
import {isolated} from "../build/isolated.mjs";
import {protectTestRun} from "../build/test-activity.mjs";
import {versionTag} from "./version.mjs";
import {approvalsSchema,profileFor,project,releaseMatrix,seedModern,targetSchema,verifyLedger,verifyModern,
  verifyPending,verifyPreserved,verifyReading,verifyRetirement} from "./predecessor-fixture.mjs";
import {execFileSync,spawn} from "node:child_process";
import {createHash,randomUUID} from "node:crypto";
import {once} from "node:events";
import {mkdirSync,readFileSync,rmSync} from "node:fs";
import {resolve,join} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import assert from "node:assert/strict";

const run=(tool,args,opts={})=>execFileSync(tool,args,{windowsHide:true,...opts});
const digest=path=>createHash("sha256").update(readFileSync(path)).digest("hex");
async function open(previous,env,callback){
  const child=spawn("dotnet",[previous],{env,cwd:join(previous,".."),windowsHide:true,stdio:"inherit"});
  try{
    for(let i=0;i<150&&child.exitCode===null;i++){
      if(await fetch(env.ASPNETCORE_URLS+"/health/ready").then(r=>r.ok,()=>false))return await callback();
      await delay(200);
    }
    throw Error("Predecessor failed readiness");
  }finally{
    if(child.exitCode===null){child.kill();await once(child,"exit");}
  }
}

function requests(env){
  return async(path,{subject="owner",body,method=body?"POST":"GET",status=200,revision}={})=>{
    const params=new URLSearchParams({sub:subject,resource:"api"});
    const token=await fetch(env.Identity__Issuer+"/fixture?"+params,{method:"POST"});
    assert.ok(token.ok);
    const authorization="Bearer "+(await token.json()).access_token;
    const response=await fetch(env.ASPNETCORE_URLS+"/api/v1/projects/"+project+path,{
      headers:{authorization,"content-type":"application/json",connection:"close",
        ...(revision?{"if-match":'"'+revision+'"'}:{})},
      body:JSON.stringify(body),method,redirect:"error"
    });
    assert.equal(response.status,status,method+" "+path+" returned "+response.status);
    if(!response.ok){await response.body?.cancel();return;}
    return response.json();
  };
}

async function verify(env,profile,expectedTag,fixture,restored=false){
  const api=requests(env);
  const [board]=await api("/dashboards");
  assert.ok(board.design.pages.length);
  await verifyReading(api);
  if(profile.modern){
    assert.equal((await (await fetch(env.ASPNETCORE_URLS+"/version")).json()).tag,expectedTag);
    assert.equal(board.id,fixture.dashboard);
    assert.equal(board.revision,fixture.publication);
    assert.deepEqual(board.design,fixture.design);
    await verifyReading(api,"reader");
    const [published]=await api("/dashboards",{subject:"reader"});
    assert.equal(published.id,fixture.dashboard);
    assert.equal(published.revision,fixture.publication);
    await api("/members",{subject:"reader",status:403});
    await verifyModern(api,fixture,restored);
  }
  return api;
}

function restoreCopy(name,{env,sql,container},schema){
  assert.ok(["interrupted","restored","forward_copy"].includes(name));
  sql("create database "+name);
  run("docker",["exec",container,"pg_restore","-U","postgres","-d",name,"-e","/tmp/before.dump"]);
  const query=input=>sql("\\connect "+name+"\n"+input);
  verifyLedger(query,schema);
  const settings={...env,Identity__AllowPublicViewing:"false",
    Database__Connection:env.Database__Connection.replace("Database=postgres","Database="+name)};
  assert.notEqual(settings.Database__Connection,env.Database__Connection);
  function quarantine(){
    query("\\set restored_database "+name+"\n"+readFileSync("src/Persistence/Recovery/quarantine.sql","utf8"));
    assert.equal(query("select count(*) from integration_grants where not revoked"),"0");
    assert.equal(query("select count(*) from projects where anonymous_viewer or public_address is not null"),"0");
    if(schema>=28)assert.equal(query("select count(*) from audit_entries where actor='recovery' "+
      "and action='report.quarantine'"),"2");
    if(schema>=29){
      assert.equal(query("select count(*) from review_schedules where due_at is not null"),"0");
      assert.equal(query("select count(*) from review_preferences"),"0");
    }
  }
  return {query,settings,quarantine};
}

function verifyFailedCutover(context,profile,fixture){
  const {query,settings}=restoreCopy("interrupted",context,profile.schema);
  const inventory="select count(*) from observations;select count(*) from audit_entries;"+
    "select count(*) from integration_grants where not revoked;select count(*) from report_editions";
  const before=query(inventory);
  // Fail after 030 has retired the old address, just before the transaction can commit.
  query(`create function fail_cutover() returns trigger language plpgsql as $test$
    begin raise exception 'synthetic cutover failure'; end $test$;
    create trigger fail_cutover after insert on schema_history
    for each row when(new.version=30) execute function fail_cutover();`);
  assert.throws(()=>run("dotnet",[context.dll,"migrate"],{
    env:settings,cwd:join(context.dll,".."),stdio:"pipe"
  }),error=>String(error.stderr).includes("synthetic cutover failure"));
  verifyLedger(query,profile.schema);
  assert.equal(query(inventory),before);
  assert.equal(query("select public_address from projects where anonymous_viewer"),fixture.address);
  assert.equal(query("select to_regclass('public_approvals') is null"),"t");
}

async function verifyForward(context,profile,fixture){
  const {query,settings,quarantine}=restoreCopy("forward_copy",context,profile.schema);
  quarantine();
  run("dotnet",[context.dll,"migrate"],{env:settings,cwd:join(context.dll,".."),stdio:"inherit"});
  verifyLedger(query,targetSchema);
  assert.equal(query("select count(*) from public_approvals"),"0");
  await open(context.dll,settings,async()=>{
    const api=await verify(settings,profile,versionTag,fixture,true);
    await verifyPending(api,fixture,query,true);
    assert.equal((await fetch(settings.ASPNETCORE_URLS+"/public/v2/projects/"+fixture.address)).status,404);
  });
}

async function rehearse(profile){
  protectTestRun();
  const root=resolve("src/Host.Tests/bin/TestRuns/previous-"+randomUUID());
  mkdirSync(root,{recursive:true});
  const previous=join(root,"published","MetricHarbor.dll");
  const {tag,schema}=profile;
  const startedAt=new Date().toISOString();
  const start=performance.now();
  let fixture,legacyFile;
  try{
    const commit=run("git",["rev-parse","--verify","refs/tags/"+tag+"^{commit}"],{encoding:"utf8"}).trim();
    const blob=run("git",["archive","--format=tar",commit],{maxBuffer:128*1024*1024});
    run("tar",["-x","-C",root,"-f","-"],{input:blob});
    const npm=process.platform==="win32"?join(process.execPath,"..","node_modules/npm/bin/npm-cli.js"):null;
    run(npm?process.execPath:"npm",npm?[npm,"ci"]:["ci"],{cwd:root,stdio:"inherit"});
    run("dotnet",["publish","src/MetricHarbor","-c","Release","-o",join(root,"published")],
      {cwd:root,stdio:"inherit"});
    await isolated(async context=>{
      const {env,sql,container,stop,dll}=context;
      const ledger=verifyLedger(sql,targetSchema);
      const api=await verify(env,profile,versionTag,fixture);
      if(legacyFile){
        const path="/datasets/"+fixture.source.id+"/imports";
        const file=await api(path+"/"+legacyFile);
        assert.equal(file.schemaVersion,1);
        assert.equal(file.unchanged,1);
        assert.equal(file.inputCountKnown,true);
        const summary=await api(path+"/reconcile",{body:[legacyFile]});
        assert.equal(summary.acceptedRows,1);
        assert.equal(summary.distinctKeys,null);
      }
      if(profile.visual){
        const scope=new URLSearchParams({dashboard:fixture.dashboard,page:fixture.page,q:"north"});
        const catalog=await api("/editions/catalog?"+scope,{subject:"reader"});
        assert.equal(catalog.total,2);
        assert.equal(catalog.nextCursor,null);
        const entries=new Map(catalog.items.map(item=>[item.id,item]));
        assert.equal(entries.get(fixture.correction).previous,fixture.edition);
        const first=entries.get(fixture.edition);
        assert.equal(first.status,"published");
        assert.deepEqual(Object.values(first.filters),[["north"]]);
        assert.equal(first.from,"2028-02-29");
        assert.equal(first.to,"2028-03-01");
        assert.ok(!("readings" in first));
        await api("/editions/catalog",{subject:"review-reader",status:403});
      }
      if(schema>=approvalsSchema){
        await verifyPreserved(env,api,fixture,sql);
      }else{
        assert.equal(sql("select count(*) from public_approvals"),"0");
        assert.equal(sql("select count(*) from projects where anonymous_viewer or public_address is not null"),"0");
        if(profile.modern){
          await verifyPending(api,fixture,sql);
          await verifyRetirement(env,api,fixture);
        }
      }
      // Freeze the candidate before restoring the independent, pre-upgrade backup.
      await stop();
      const rollbackStart=Date.now();
      if(schema===29)verifyFailedCutover(context,profile,fixture);
      const {query:restored,settings:frozen,quarantine}=restoreCopy("restored",context,schema);
      quarantine();
      await open(previous,frozen,async()=>{
        const original=await verify(frozen,profile,tag,fixture,true);
        if(profile.modern){
          await verifyPending(original,fixture,restored,true);
          const route=schema>=approvalsSchema?"v2":"v1";
          assert.equal((await fetch(frozen.ASPNETCORE_URLS+"/public/"+route+"/projects/"+fixture.address)).status,404);
        }
      });
      const rollbackMs=Date.now()-rollbackStart;
      if(schema===29)await verifyForward(context,profile,fixture);
      console.log(JSON.stringify({tag,commit,schema,startedAt,finishedAt:new Date().toISOString(),
        rollbackMs,failedCutoverAndForward:schema===29,
        previousSha256:digest(previous),candidate:versionTag,
        candidateSha256:digest(dll),postgresImage:run("docker",["inspect","--format","{{.Image}}",container],
          {encoding:"utf8"}).trim(),applied:ledger.slice(schema),restoredSchema:schema}));
    },async({env,sql,container,releasePortal})=>{
      env.Identity__AllowPublicViewing="true";
      env.Identity__Demo="false";
      run("dotnet",[previous,"migrate"],{env,cwd:join(root,"published"),stdio:"inherit"});
      verifyLedger(sql,schema);
      sql(readFileSync(join(root,"src/Persistence/Demo/setup.sql"),"utf8"));
      // The predecessor must bind the same origin before the candidate can start.
      releasePortal();
      await open(previous,env,async()=>{
        const api=requests(env);
        const [source]=await api("/datasets");
        const receipt=await api("/datasets/"+source.id+"/imports",{body:{batchId:randomUUID(),
          mode:"upsert",schemaVersion:1,rows:[{observedAt:"2028-02-29T21:00:00Z",store:"west",
            region:"Central",count:7,revenue:35}]}});
        assert.equal(receipt.inserted,1);
        if(schema===32){
          const command=action=>"/workspace/"+action+"/"+randomUUID();
          const packet={target:source.id,schema:source.version,rows:[{observedAt:"2028-02-29T21:00:00Z",
            store:"west",region:"Central",count:7,revenue:35}]};
          const inspection=await api(command("inspect"),{body:packet});
          assert.equal(inspection.unchanged,1);
          const manifest={target:source.id,schema:source.version,stamp:inspection.stamp,
            count:1,file:randomUUID(),chunks:[inspection.chunk]};
          const {id:job}=await api(command("begin-file"),{body:manifest});
          await api(command("stage"),{body:{...packet,job}});
          await api(command("apply-file"),{body:{job}});
          legacyFile=job;
        }
        if(profile.modern){
          const [board]=await api("/dashboards");
          fixture=await seedModern(env,api,profile,source,board);
        }
        await verify(env,profile,tag,fixture);
      });
      if(!profile.modern){
        sql("update projects set public_address=gen_random_uuid(),anonymous_viewer=true;"+
          "insert into integration_grants(project_id,id,subject,profile,expires,author) "+
          "select '"+project+"',gen_random_uuid(),'fixture','viewer',now()+interval '1 day',id from users where portal;");
      }
      run("docker",["exec",container,"pg_dump","-U","postgres","-Fc","-f","/tmp/before.dump","postgres"]);
    });
    console.log(tag,"rehearsal complete",Math.round(performance.now()-start),"ms");
  }finally{
    rmSync(root,{recursive:true,force:true});
  }
}

const selected=process.argv[2]??"v2.2.0";
for(const tag of selected==="--matrix"?releaseMatrix:[selected])await rehearse(profileFor(tag));
