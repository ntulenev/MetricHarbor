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
});
