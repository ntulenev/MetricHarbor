// Opt-in only. Source and destination are independent disposable PostgreSQL containers.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
import {versionTag} from "./version.mjs";
import {isolated,withDatabase} from "../build/isolated.mjs";
import {project,seedModern,targetSchema,verifyLedger,verifyModern,verifyReading} from "./predecessor-fixture.mjs";

await isolated(async({env,origin,container,sql,token,stop,restart})=>{
  sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
  const api=async(path,{subject="owner",body,method=body?"POST":"GET",status=200,revision}={})=>{
    const response=await fetch(origin+"/api/v1/projects/"+project+path,{method,headers:{
      authorization:"Bearer "+await token(subject),"content-type":"application/json",
      ...(revision?{"if-match":'"'+revision+'"'}:{})
    },body:JSON.stringify(body)});
    const result=await response.json();
    assert.equal(response.status,status,method+" "+path+" "+response.status+" "+result.code);
    return result;
  };
  const [dataset]=await api("/datasets");
  await api("/datasets/"+dataset.id+"/imports",{body:{batchId:randomUUID(),mode:"upsert",schemaVersion:1,
    rows:[{observedAt:"2028-02-29T21:00:00Z",store:"west",region:"Central",count:7,revenue:35}]}});
  const [board]=await api("/dashboards");
  const fixture=await seedModern(env,api,{schema:targetSchema,visual:true,views:true,
    alerts:true,editions:true,schedules:true},dataset,board);
  await verifyModern(api,fixture);
  const report="/editions/"+fixture.edition;
  const before=await api(report);
  const decision=await api("/decisions",{status:201,body:{edition:before.id,
    widget:before.readings[0].widget,point:0,note:"Check delivery count"}});
  const path="/decisions/"+decision.id;
  const assigned=await api(path,{method:"PUT",revision:decision.revision,
    body:{action:"assign",owner:decision.actor,due:"2028-03-05"}});
  const history=await api(path+"/history");
  assert.equal(history.total,2);
  const publicUrl=origin+"/public/v2/projects/"+fixture.address+"/dashboards";
  const publicResult=async status=>{
    const response=await fetch(publicUrl,{redirect:"error"});
    assert.equal(response.status,status);
    if(status===200)assert.deepEqual((await response.json()).map(b=>b.id),[board.id]);
    else await response.body?.cancel();
  };
  await publicResult(200);
  const correction=await api("/editions/"+fixture.correction);
  assert.equal(correction.previous,before.id);
  const operator=sql("select id from users where portal");
  await api("/workspace/grant-backup/"+randomUUID(),{body:{id:operator}});
  await api("/workspace/schedule/"+randomUUID(),{body:{days:1}});
  await stop();

  // Capture a recovery point with writes stopped. Never issue a restore or quarantine command on the source.
  const sourceState=()=>sql("select row_to_json(s) from (select "+
    "(select count(*) from observations) as observations,"+
    "(select count(*) from audit_entries) as events,"+
    "(select count(*) from report_editions where status='published') as editions,"+
    "(select count(*) from report_decisions) as revisions,"+
    "(select count(*) from public_approvals) as approvals,"+
    "(select count(*) from integration_grants where not revoked) as grants,"+
    "(select count(*) from review_schedules where due_at is not null) as schedules) s");
  const protectedTables=["backup_operators","backup_schedules","review_preferences","review_schedules",
    "integration_grants","report_decisions","report_editions","observations","public_approvals","memberships"];
  const snapshot=()=>sql("select json_build_array("+protectedTables.map(table=>
    "(select encode(sha256(convert_to(string_agg(to_jsonb(t)::text,chr(10) order by to_jsonb(t)::text),"+
    "'UTF8')),'hex') from "+table+" t)").join(",")+")");
  const protectedBefore=snapshot();
  const baseline=sourceState();
  const inventory=JSON.parse(baseline);
  assert.equal(inventory.editions,2);
  assert.equal(inventory.revisions,2);
  for(const key of ["grants","approvals","schedules","observations"])assert.ok(inventory[key]>0);
  const recoveryPoint=new Date(sql("select clock_timestamp()")).toISOString();
  const archive=execFileSync("docker",["exec",container,"pg_dump","-U","postgres","-Fc","postgres"],
    {windowsHide:true,maxBuffer:32*1024*1024});
  const started=Date.now();
  const original=env.Database__Connection;
  try{
    await withDatabase(env.Identity__Issuer,async target=>{
      assert.notEqual(target.container,container);
      assert.match(target.port,/^\d+$/);
      assert.ok(!original.includes(";Port="+target.port+";"));
      target.sql("create database decision_restore");
      const restored=input=>target.sql("\\connect decision_restore\n"+input);
      execFileSync("docker",["exec","-i",target.container,"pg_restore","-U","postgres",
        "-d","decision_restore","--exit-on-error","--single-transaction"],{windowsHide:true,input:archive});
      verifyLedger(restored,targetSchema);
      const count=(table,where="true")=>Number(restored("select count(*) from "+table+" where "+where));
      assert.equal(count("observations"),inventory.observations);
      assert.equal(count("report_decisions"),inventory.revisions);
      assert.equal(count("public_approvals"),inventory.approvals);
      assert.equal(count("review_schedules","due_at is not null"),inventory.schedules);
      assert.equal(count("integration_grants","not revoked"),inventory.grants);
      for(const table of ["backup_operators","backup_schedules","review_preferences"])assert.ok(count(table)>0);
      const quarantine=readFileSync("src/Persistence/Recovery/quarantine.sql","utf8");
      assert.throws(()=>restored("\\set restored_database other_copy\n"+quarantine));
      assert.equal(count("report_editions","status='published'"),inventory.editions);
      restored("\\set restored_database decision_restore\n"+quarantine);
      assert.equal(count("integration_grants","not revoked"),0);
      assert.equal(count("public_approvals"),0);
      assert.equal(count("projects","anonymous_viewer or public_address is not null"),0);
      assert.equal(count("review_schedules","due_at is not null or (definition#>>'{Cadence,Enabled}')::boolean"),0);
      assert.equal(count("review_preferences"),0);
      assert.equal(count("backup_schedules"),0);
      assert.equal(count("backup_operators"),0);
      assert.equal(count("report_editions","status='draft'"),inventory.editions);
      assert.equal(count("report_decisions"),inventory.revisions);
      assert.equal(count("project_jobs","stage='cancelled' and id='"+fixture.job+"'"),1);
      const isolatedConnection="Host=127.0.0.1;Port="+target.port+";Username=postgres;Database=decision_restore";
      env.Database__Connection=isolatedConnection;
      try{
        await restart(false);
        for(const table of ["backup_operators","backup_schedules","review_preferences"])assert.equal(count(table),0);
        // Keep the host capable of serving approved links to test actual revocation.
        await publicResult(404);
        await verifyModern(api,fixture,true);
        await verifyReading(api,"reader");
        assert.equal((await api("/decisions")).total,0);
        await api(path,{status:404});
        await api(path+"/history",{status:404});
        await api(path,{method:"PUT",body:{action:"close"},revision:assigned.revision,status:404});
        const held=await api(report);
        assert.deepEqual(held.readings,before.readings);
        const heldCorrection=await api("/editions/"+fixture.correction);
        assert.equal(heldCorrection.previous,held.id);
        assert.deepEqual(heldCorrection.readings,correction.readings);
        await api(report+"/publish",{body:{reason:"Verified private restoration"},revision:held.revision});
        assert.deepEqual(await api(path),assigned);
        assert.deepEqual(await api(path+"/history"),history);
        assert.equal((await api("/decisions")).total,1);
        await api(path,{subject:"reader",status:403});
        await api(path,{subject:"review-reader",status:403});
        await api("/editions/"+fixture.correction,{subject:"reader",status:404});
        assert.deepEqual((await api(report,{subject:"reader"})).readings,before.readings);
        await publicResult(404);
      }finally{
        await stop();
      }
    });
  }finally{
    env.Database__Connection=original;
    archive.fill(0);
    assert.ok(snapshot()===protectedBefore,"Protected source content changed");
    assert.equal(sourceState(),baseline,"Source changed during recovery checks");
  }
  console.log(JSON.stringify({version:versionTag,schema:targetSchema,recoveryPoint,
    verifiedAt:new Date().toISOString(),elapsedMs:Date.now()-started,
    observations:inventory.observations,editionsCompared:inventory.editions,decisionRevisions:inventory.revisions,
    accessRevoked:true,schedulesPaused:true,publicLinksDisabled:true,sourceUnchanged:true}));
},async({env})=>{env.Identity__AllowPublicViewing="true";});
