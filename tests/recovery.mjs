import assert from "node:assert/strict";
import {createHash,randomUUID} from "node:crypto";
import {chromium} from "@playwright/test";
import {createServer} from "node:net";
import {once} from "node:events";
import {project} from "./predecessor-fixture.mjs";
import {beginReader,prepareInstallation,saveInstallation,verifyIssuer} from "./recovery-identity.mjs";
import {versionTag} from "./version.mjs";
import { checkDays } from "./daily-totals.mjs";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, mkdtempSync, rmSync, mkdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { isolated, withDatabase } from "../build/isolated.mjs";
const docker = (...args) => execFileSync("docker", args, { windowsHide: true });
// Enumerate relations on each side so missing tables, empty tables and sequence state all matter.
const inventory = String.raw`
select format('select %L,coalesce(jsonb_agg(to_jsonb(r) order by to_jsonb(r)::text),''[]''::jsonb) from (select %s from %I.%I) r;',
              relname,case when relkind='S' then 'last_value,is_called' else '*' end,nspname,relname)
from pg_class c join pg_namespace n on c.relnamespace=n.oid
where nspname='public' and relkind in ('r','p','S') order by relname
\gexec
`;
const root="src/Host.Tests/bin/TestRuns";
mkdirSync(root,{recursive:true});
const dir=mkdtempSync(join(root,"mh-recovery-"));
let browser,attempts=0;
const sink=createServer(socket=>{ attempts++; socket.destroy(); });
try {
  sink.listen(0,"127.0.0.1");
  await once(sink,"listening");
  await isolated(rehearse,({env,sql})=>{
    prepareInstallation(env,dir);
    sql(readFileSync("build/local.sql","utf8"));
  });
} finally {
  sink.close();
  try { await browser?.close(); }
  finally { rmSync(dir,{recursive:true,force:true}); }
}

async function rehearse({ origin, sql, token, stop, restart, container, env, issuer, dll }) {
  const startedAt=new Date().toISOString();
  sql(readFileSync("src/Persistence/Demo/setup.sql", "utf8"));
  // Register the loopback destination only after its project exists.
  env.Notifications__Routes__0__Project=project;
  env.Notifications__Routes__0__Alias="isolated";
  env.Notifications__Routes__0__Webhook="https://127.0.0.1:"+sink.address().port+"/";
  await restart();
  const restoreSettings=saveInstallation(env,dir);
  browser=await chromium.launch();
  await verifyIssuer(origin,issuer);
  const owner = await token("owner"),
    service = await token("backup-reader");
  const request = async (path, credential, body, revision, method) => {
    const response = await fetch(origin + "/api/v1/projects" + path, {
      headers: {
        authorization: "Bearer " + credential,
        "content-type": "application/json",
        ...(revision ? { "If-Match": '"' + revision + '"' } : {}),
      },
      method: method ?? (revision ? "PUT" : body ? "POST" : "GET"),
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: response.status, data: await response.json() };
  };
  const store=(await request("",owner)).data.find(item=>item.id===project);
  const path = "/" + store.id;
  const [ds] = (await request(path + "/datasets", owner)).data;
  const subscription=await request(path+"/alerts/subscriptions/isolated",owner,
    {enabled:true,criticalOnly:false,quietFrom:0,quietUntil:0},1);
  assert.equal(subscription.status,200);
  assert.equal(subscription.data.subscription.enabled,true);
  assert.equal(sql("select count(*) from alert_subscriptions"),"1");
  const grant = await request(path + "/integrations", owner, {
    subject: "backup-reader",
    datasets: [ds.id],
    profile: "viewer",
    expires: new Date(Date.now() + 3600000).toISOString(),
  });
  assert.equal(grant.status, 201);
  const [board] = (await request(path+"/dashboards",owner)).data;
  const shared = await request(
    path + "/public-approvals",
    owner,
    { publications: [{ dashboard: board.id, revision: board.revision }] },
    store.revision,
  );
  const publicUrl = origin + "/public/v2/projects/" + shared.data.publicAddress;
  assert.equal((await fetch(publicUrl)).status, 200);
  const query = path + "/metrics/volume/values?from=2028-02-29&to=2028-03-01";
  assert.equal((await request(query, service)).data.points[0].value, 25);
  async function action(name,body,key=randomUUID(),credential=owner){
    const res=await request(path+"/workspace/"+name+"/"+key,credential,body);
    assert.equal(res.status,200,name+" "+JSON.stringify(res.data).slice(0,200));
    return res.data;
  }
  const dataset=ds.id;
  const operator=sql("select id from users where portal");
  const readerId=sql("select id from users where subject='reader'");
  const removedId=sql("select id from users where subject='editor'");
  const removeMember=async credential=>{
    const current=(await request(path,credential)).data;
    const removal=await request(path+"/members/"+removedId,credential,null,current.revision,"DELETE");
    assert.equal(removal.status,200);
    assert.equal((await request(query,await token("editor"))).status,404);
  };
  const existing=await (await beginReader(browser,origin))(query,"25",readerId);
  const challenge=await beginReader(browser,origin);
  assert.equal((await request(query,await token("editor"))).status,200);
  await action("grant-backup",{id:operator});
  await action("schedule",{days:1});
  await action("expect",{dataset,owner:operator,hours:24});
  const found=await action("find-rows",{dataset,date:"2028-02-29",term:"north"});
  const changes=found.rows.map(row=>({id:row.id,revision:row.revision,value:String(+row.payload.count.Text+1)}));
  const order={dataset,field:"count",reason:"Fixture adjustment",stamp:found.stamp,changes};
  const key=randomUUID();
  const receipt=await action("correct",order,key);
  const undo={dataset,correction:receipt.id,reason:"Restore reference total"};
  assert.equal((await request(query,owner)).data.points[0].value,27);
  const base={target:dataset,schema:ds.version};
  const packet={...base,rows:[{observedAt:"2029-01-03T08:00:00Z",store:"north",region:"Coast",count:7,revenue:1}]};
  const preview=await action("inspect",packet);
  await action("template",{...base,mapping:{count:"events"}});
  const manifest={...base,stamp:preview.stamp,count:1,file:randomUUID(),chunks:[preview.chunk]};
  const job=(await action("begin-file",manifest)).id;
  await action("stage",{...packet,job});
  assert.equal(sql("select count(*) from staged_observations"),"1");
  assert.equal(sql("select count(*) from backup_schedules"),"1");
  const state = sql(inventory);
  for(const name of ["metrics","project_jobs","project_requests","staged_observations","delivery_templates",
    "backup_schedules","delivery_expectations","correction_changes","correction_batches","migration_switches"])
    assert.ok(state.split("\n").some(row=>row.startsWith(name+"|")),name);
  assert.ok(state.includes('"is_called"'),"Missing sequence state");
  const file = join(dir, "db.dump");
  const cutoff=Date.now();
  const lastAudit=sql("select max(id) from audit_entries");
  const latestWrite=sql("select at from audit_entries order by id desc limit 1");
  const latestWriteMs=Number(sql("select extract(epoch from at)*1000 from audit_entries order by id desc limit 1"));
  docker(
    "exec",
    container,
    "pg_dump",
    "-U",
    "postgres",
    "-Fc",
    "-f",
    "/tmp/primary.dump",
    "postgres",
  );
  docker("cp", container + ":/tmp/primary.dump", file);
  // A write after the dump must be absent in an independent installation.
  await action("undo",undo);
  await action("cancel-upload",{job});
  await action("schedule",{days:0});
  assert.equal(sql("select count(*) from staged_observations"),"0");
  assert.equal((await request(query,owner)).data.points[0].value,25);
  const disable=await request(path+"/public-approvals",owner,{publications:[]},
    (await request(path,owner)).data.revision);
  assert.equal(disable.status,200);
  assert.equal((await fetch(publicUrl)).status,404);
  const revoked=await request(path+"/integrations/"+grant.data.id+"/revoke",owner,{},
    grant.data.revision,"POST");
  assert.equal(revoked.status,200);
  assert.equal((await request(query,service)).status,404);
  await removeMember(owner);
  // Retain a delivery accepted after cutoff separately, just as a producer would.
  const delivery={batchId:randomUUID(),mode:"upsert",schemaVersion:ds.version,
    rows:[{observedAt:"2029-01-04T08:00:00Z",store:"west",region:"Central",count:11,revenue:5}]};
  const deliver=credential=>request(path+"/datasets/"+dataset+"/imports",credential,delivery);
  const batchCount="select count(*) from import_batches where batch_id='"+delivery.batchId+"'";
  assert.equal((await deliver(owner)).data.inserted,1);
  assert.equal(sql(batchCount),"1");
  assert.notEqual(sql(inventory),state);
  const start=Date.now();
  await stop();
  // Simulate loss without deleting the original installation.
  sql("\\connect template1\nalter database postgres with allow_connections=false");
  assert.throws(()=>sql("select 1"),/not currently accepting connections/);
  await withDatabase(issuer,async ({container:target,port,sql:targetSql})=>{
    assert.notEqual(target,container);
    targetSql("create role portal login");
    const archiveBytes=statSync(file).size;
    const disk=()=>Number(targetSql("select pg_database_size('postgres')+pg_database_size('restored')+"+
      "(select sum(size) from pg_ls_waldir())"));
    targetSql("create database restored");
    docker("cp", file, target + ":/tmp/new.dump");
    docker(
      "exec",
      target,
      "pg_restore",
      "-U",
      "postgres",
      "--exit-on-error",
      "-d",
      "restored",
      "/tmp/new.dump",
    );
    const restoredDatabaseAndWal=disk();
    const restore = (input) => targetSql("\\connect restored\n" + input);
    const restored = restore(inventory).split("\n");
    assert.equal(restore("select max(id) from audit_entries"),lastAudit);
    assert.equal(restore("select at from audit_entries order by id desc limit 1"),latestWrite);
    assert.equal(restore(batchCount),"0");
    assert.equal(restore("select has_schema_privilege('portal','public','create') or "+
      "has_table_privilege('portal','audit_entries','update,delete,truncate') or "+
      "has_table_privilege('portal','schema_history','update,delete,insert')"),"f");
    const expected = state.split("\n");
    assert.equal(restored.length,expected.length);
    expected.forEach((row,index)=>assert.ok(
      restored[index] === row,
      "Restored inventory differs at "+row.split("|")[0],
    ));
    assert.notEqual(restore("begin; delete from backup_schedules;\n"+inventory+"rollback;"),state);
    assert.equal(restore(inventory),state);
    const quarantine = readFileSync(
      "src/Persistence/Recovery/quarantine.sql",
      "utf8",
    );
    const quarantineCopy=()=>restore("\\set restored_database restored\n"+quarantine);
    const current=Number(restore("select max(version) from schema_history"));
    const migrations=readdirSync("src/Persistence/Migrations").filter(file=>file.endsWith(".sql"));
    assert.equal(current,migrations.length);
    checkDays(restore);
    restore("delete from schema_history where version=3");
    assert.throws(quarantineCopy,/division by zero/);
    restore("insert into schema_history values(3),("+(current+1)+")");
    assert.throws(quarantineCopy,/division by zero/);
    restore("delete from schema_history where version="+(current+1));
    assert.equal(restore(inventory),state);
    restore("\\set restored_database restored\n" + quarantine);
    assert.equal(
      restore("select count(*) from audit_entries where actor='recovery'"),
      "2",
    );
    env.Database__Connection = env.Database__Connection.replace(/Port=\d+/,"Port="+port).replace(
      "Database=postgres",
      "Database=restored",
    );
    env.Database__Connection=env.Database__Connection.replace("Username=postgres","Username=portal");
    assert.ok(env.Database__Connection.includes("Username=portal;Database=restored"));
    restoreSettings();
    await restart();
    assert.equal((await existing.request.get(origin+"/api/v1/me")).status(),401);
    await verifyIssuer(origin,issuer);
    assert.equal((await (await fetch(origin+"/version")).json()).tag,versionTag);
    assert.equal(restore("select count(*) from integration_grants where not revoked"),"0");
    assert.equal(restore("select count(*) from audit_entries where actor='recovery' and "+
      "((action='grant.revoke' and resource='"+grant.data.id+"') or "+
      "(action='viewer.disable' and resource='"+store.id+"'))"),"2");
    assert.equal((await fetch(publicUrl)).status, 404);
    assert.equal((await request(query, service)).status, 404);
    assert.equal(restore("select count(*) from public_approvals"),"0");
    assert.equal(restore("select count(*) from alert_subscriptions"),"0");
    assert.equal(restore("select count(*) from backup_schedules"),"0");
    assert.equal(restore("select count(*) from backup_operators"),"0");
    assert.equal(restore("select stage from project_jobs where id='"+job+"'"),"cancelled");
    assert.equal(restore("select count(*) from staged_observations"),"1");
    const signingIn=await token("owner");
    assert.equal((await request(query,signingIn)).data.points[0].value,27);
    assert.deepEqual(await action("correct",order,key,signingIn),receipt);
    assert.equal((await request(query,signingIn)).data.points[0].value,27);
    assert.equal((await request(path+"/workspace/apply-file/"+randomUUID(),signingIn,{job})).status,412);
    await action("undo",undo,randomUUID(),signingIn);
    await removeMember(signingIn);
    const reapplied=await deliver(signingIn);
    assert.equal(reapplied.data.inserted,1);
    assert.deepEqual(await deliver(signingIn),reapplied);
    assert.equal(restore(batchCount),"1");
    const later=path+"/metrics/volume/values?from=2029-01-04&to=2029-01-05";
    assert.equal((await request(later,await token("reader"))).data.points[0].exactValue,"11");
    checkDays(restore);
    assert.equal((await request(query, signingIn)).data.points[0].value, 25);
    await challenge(query,"25",readerId);
    await (await beginReader(browser,origin))(query,"25",readerId);
    const ready=Date.now();
    const elapsedMs=ready-start, snapshotAgeMs=start-cutoff;
    const recoveryPointAgeMs=Math.ceil(start-latestWriteMs);
    assert.ok(elapsedMs>=0&&elapsedMs<=60*60*1000,"Local recovery exceeded one hour");
    assert.ok(snapshotAgeMs>=0&&snapshotAgeMs<=24*60*60*1000,"Snapshot older than one day");
    assert.ok(recoveryPointAgeMs>=0&&recoveryPointAgeMs<=24*60*60*1000,"Latest write older than one day");
    env.Identity__AllowPublicViewing = "true";
    await restart();
    assert.equal((await fetch(publicUrl)).status, 404);
    assert.equal((await request(query,service)).status,404);
    assert.equal((await request(query,await token("editor"))).status,404);
    assert.equal(attempts,0);
    console.log(JSON.stringify({candidate:versionTag,
      candidateSha256:createHash("sha256").update(readFileSync(dll)).digest("hex"),
      postgresImage:docker("inspect","--format","{{.Image}}",target).toString().trim(),
      startedAt,cutoff:new Date(cutoff),outage:new Date(start),ready:new Date(ready),
      elapsedMs,snapshotAgeMs,recoveryPointAgeMs,archiveBytes,restoredDatabaseAndWal,afterRestart:disk(),
      lastAudit,latestWrite,inventoryEntries:expected.length,restoredSchema:current,
      notificationAttempts:attempts,replayedBatches:Number(restore(batchCount))}));
  });
}
