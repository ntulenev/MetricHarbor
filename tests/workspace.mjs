import {goalsDemo} from "../build/goals-demo.mjs";
import {checkDays} from "./daily-totals.mjs";
import {transfer} from "./transfer.mjs";
import {migrateSource} from "./migrate-source.mjs";
import {promisify} from "node:util";
import {execFile} from "node:child_process";
import {randomBytes} from "node:crypto";
import {mkdirSync,writeFileSync} from "node:fs";
import {join,resolve} from "node:path";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { isolated } from "../build/isolated.mjs";

await isolated(async ({origin,token,sql,container,restart})=>{
  sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
  const project=slug=>sql("select project_id from projects where slug='"+slug+"'");
  const id=project("online-store");
  const owner=sql("select id from users where portal");
  async function send(action,body,status=200,who="owner",key=randomUUID(),pid=id){
    const res=await fetch(origin+"/api/v1/projects/"+pid+"/workspace/"+action+(body?"/"+key:""),{
      method:body?"POST":"GET",headers:{connection:"close",authorization:"Bearer "+await token(who),"content-type":"application/json"},
      body:JSON.stringify(body)
    });
    const data=await res.json();
    assert.equal(res.status,status,action+":"+JSON.stringify(data).slice(0,200));
    return data;
  }
  await send("backups",undefined,403,"reader");
  await send("backup",{},403);
  await send("grant-backup",{id:owner});
  assert.equal((await send("backups")).canBackup,true);
  const queued=await send("backup",{});
  assert.deepEqual(await send("backup",{},200,"owner",queued.id),queued);
  await send("configuration",{},409,"owner",queued.id);
  await send("cancel",{id:queued.id});
  await send("retry",{id:queued.id});
  await send("cancel",{id:queued.id});
  await send("revoke-backup",{id:owner});
  await send("retry",{id:queued.id},403);
  await send("grant-backup",{id:owner});
  await restart();
  assert.equal((await send("backups")).jobs[0].stage,"cancelled");
  console.log("Job permissions, idempotency, cancellation and restart passed");
  const scratch="src/Host.Tests/bin/TestRuns/backups-"+randomUUID();
  const dir=resolve(scratch);
  mkdirSync(dir,{recursive:true});
  const env={...process.env,HARBOR_TEST_CONTAINER:container,HARBOR_BACKUP_DIR:dir,
    HARBOR_BACKUP_KEY:randomBytes(32).toString("base64")};
  const run=(overrides={})=>promisify(execFile)(process.execPath,["build/backup-worker.mjs","--once"],
    {env:{...env,...overrides},windowsHide:true,timeout:240000}).catch(error=>{
      if(process.env.HARBOR_TEST_DIAGNOSTICS)console.error(error.stderr);
      throw error;
    });
  const info=async id=>(await send("backups")).jobs.find(job=>job.id===id);
  const job=async(action,options={})=>{
    const ref=await send(action,options);
    await run();
    const item=await info(ref.id);
    assert.equal(item.stage,"complete",JSON.stringify(item));
    return item;
  };
  const full=await job("backup");
  assert.equal(full.result.format,2);
  assert.ok(full.result.bytes>0);
  assert.equal(full.result.counts.observations,42);
  await send("recover",{id:full.id,slug:"example",name:"Example"},400);
  const file=join(dir,full.id+".mhb");
  const original=readFileSync(file);
  assert.equal(original.includes("Online Store"),false);
  writeFileSync(file,original.subarray(0,original.length-3));
  const invalid=await send("verify",{id:full.id});
  await assert.rejects(run());
  assert.equal((await info(invalid.id)).stage,"failed");
  writeFileSync(file,original);
  await job("verify",{id:full.id});
  await send("schedule",{days:60},400);
  const failedCheck=await send("verify",{id:full.id});
  await assert.rejects(run({HARBOR_BACKUP_DIR:join(dir,"missing")}));
  assert.equal((await info(failedCheck.id)).stage,"failed");
  assert.ok((await info(full.id)).last_verified_at);
  assert.equal((await send("backups")).latest,null);
  assert.equal((await send("migration-panel")).verified,null);
  await send("recover",{id:full.id,slug:"example",name:"Example"},400);
  await job("verify",{id:full.id});
  await send("expire",{id:full.id},409);
  const missing=await send("configuration",{});
  await assert.rejects(run({HARBOR_BACKUP_DIR:join(dir,"missing")}));
  assert.equal((await info(missing.id)).stage,"failed");
  const dashboard=sql("select id from dashboards where project_id='"+id+"'");
  await send("configuration",{dashboard:randomUUID()},404);
  const structure=await job("configuration",{dashboard});
  assert.equal(structure.result.counts.observations,undefined);
  await job("verify",{id:structure.id});
  console.log("Encrypted snapshots, separate verification, truncation and storage failure passed");
  const copy=async (source,slug)=>job("recover",{id:source.id,name:"Recovered "+slug,slug});
  const first=(await copy(full,"recovered")).result.project;
  const second=(await copy(full,"second")).result.project;
  assert.notEqual(first,second);
  for(const copyId of [first,second]){
    assert.equal(sql("select count(*) from observations where project_id='"+copyId+"'"),"42");
    assert.equal(sql("select count(*) from memberships where project_id='"+copyId+"'"),"1");
    assert.equal(sql("select count(*) from integration_grants where project_id='"+copyId+"'"),"0");
    assert.equal(sql("select public_address is null and not anonymous_viewer from projects where project_id='"+copyId+"'"),"t");
    const api=async path=>{
      const response=await fetch(origin+"/api/v1/projects/"+copyId+path,{headers:{connection:'close',authorization:"Bearer "+await token("owner")}});
      assert.equal(response.status,200);
      return response.json();
    };
    assert.equal((await api("/dashboards")).length,1);
    const values=await api("/metrics/volume/values?from=2028-02-29&to=2028-03-01");
    assert.equal(values.points[0].exactValue,"25");
  }
  const structureCopy=await copy(structure,"structure");
  assert.deepEqual(structureCopy.result.proposedMembers,[]);
  const skeleton=structureCopy.result.project;
  assert.equal(sql("select count(*) from observations where project_id='"+skeleton+"'"),"0");
  assert.equal(sql("select count(*) from dashboards where project_id='"+skeleton+"' and published is null"),"1");
  const count=sql("select count(*) from projects");
  await send("recover",{id:full.id,slug:"second",name:"Duplicate"});
  await assert.rejects(run());
  assert.equal(sql("select count(*) from projects"),count);
  console.log("Independent restore, fresh identities, exact values and failed promotion rollback passed");
  await transfer({env,full,id,owner,dir});
  await send("schedule",{days:1});
  sql("update backup_schedules set due=now()");
  await run();
  assert.equal((await send("backups")).jobs[0].operation,"verify");
  await run();
  const secondPoint=(await send("backups")).jobs.find(j=>j.operation==="backup");
  assert.ok(secondPoint.verified_at);
  await send("schedule",{days:0});
  const expiration=await send("expire",{id:secondPoint.id});
  sql(`create function interrupt_expiry() returns trigger language plpgsql as $$
    begin if new.stage='expired' then raise exception 'receipt interrupted'; end if; return new; end $$;
    create trigger interrupted before update on project_jobs for each row execute function interrupt_expiry();`);
  await assert.rejects(run());
  assert.equal((await info(expiration.id)).stage,"failed");
  assert.equal((await info(secondPoint.id)).stage,"removing");
  sql("drop trigger interrupted on project_jobs; drop function interrupt_expiry()");
  await send("retry",{id:expiration.id});
  await run();
  assert.equal((await info(expiration.id)).result.reconciled,true);
  assert.equal((await info(secondPoint.id)).stage,"expired");
  await send("expire",{id:full.id},409);
  await migrateSource({id,send,origin,token,sql,backup:full.id,restart});
  const pending=await send("backup",{});
  sql(`insert into project_jobs(id,project_id,owner_id,operation,input_revision,stage)
    select gen_random_uuid(),'${id}','${owner}','verify',1,'complete' from generate_series(1,105)`);
  const page=await send("backups");
  assert.ok(page.more);
  assert.ok(page.jobs.some(j=>j.id===pending.id));
  assert.ok(page.jobs.some(j=>j.id===full.id));
  assert.ok((await send("backups?offset=50")).more);
  await send("cancel",{id:pending.id});
  const demo=await goalsDemo(origin,token);
  const onDemo=(action,body)=>send(action,body,200,"owner",randomUUID(),demo.project);
  const complete=async (action,body)=>{
    const task=await onDemo(action,body);
    await run();
    const item=(await onDemo("backups")).jobs.find(job=>job.id===task.id);
    assert.equal(item.stage,"complete",JSON.stringify(item));
    return item;
  };
  await onDemo("grant-backup",{id:owner});
  const point=await complete("backup",{});
  await complete("verify",{id:point.id});
  const restored=await complete("recover",{id:point.id,name:"Recovered targets",slug:"target-copy"});
  await demo.check(restored.result.project);
  console.log("Published targets, paired inputs and prior periods restored privately");
  checkDays(sql);
});
