import {execFileSync} from "node:child_process";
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
      method:body?"POST":"GET",headers:{authorization:"Bearer "+await token(who),"content-type":"application/json"},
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
  const run=(overrides={})=>execFileSync(process.execPath,["build/backup-worker.mjs","--once"],
    {env:{...env,...overrides},stdio:"pipe",windowsHide:true,timeout:120000});
  const info=async id=>(await send("backups")).jobs.find(job=>job.id===id);
  const job=async(action,options={})=>{
    const ref=await send(action,options);
    run();
    const item=await info(ref.id);
    assert.equal(item.stage,"complete",JSON.stringify(item));
    return item;
  };
  const full=await job("backup");
  assert.ok(full.result.bytes>0);
  assert.equal(full.result.counts.observations,42);
  await send("recover",{id:full.id,slug:"example",name:"Example"},400);
  const file=join(dir,full.id+".mhb");
  const original=readFileSync(file);
  assert.equal(original.includes("Online Store"),false);
  writeFileSync(file,original.subarray(0,original.length-3));
  const invalid=await send("verify",{id:full.id});
  assert.throws(()=>run());
  assert.equal((await info(invalid.id)).stage,"failed");
  writeFileSync(file,original);
  await job("verify",{id:full.id});
  await send("expire",{id:full.id},409);
  const missing=await send("configuration",{});
  assert.throws(()=>run({HARBOR_BACKUP_DIR:join(dir,"missing")}));
  assert.equal((await info(missing.id)).stage,"failed");
  const structure=await job("configuration");
  assert.equal(structure.result.counts.observations,undefined);
  await job("verify",{id:structure.id});
  console.log("Encrypted snapshots, separate verification, truncation and storage failure passed");
});
