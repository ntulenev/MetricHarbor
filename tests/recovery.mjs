import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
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
await isolated(async ({ origin, sql, token, restart, container, env, issuer }) => {
  sql(readFileSync("src/Persistence/Demo/setup.sql", "utf8"));
  const owner = await token("owner"),
    service = await token("backup-reader");
  const request = async (path, credential, body, revision) => {
    const response = await fetch(origin + "/api/v1/projects" + path, {
      headers: {
        authorization: "Bearer " + credential,
        "content-type": "application/json",
        ...(revision ? { "If-Match": '"' + revision + '"' } : {}),
      },
      method: revision ? "PUT" : body ? "POST" : "GET",
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: response.status, data: await response.json() };
  };
  const [, store] = (await request("", owner)).data;
  const path = "/" + store.id;
  const [ds] = (await request(path + "/datasets", owner)).data;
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
  const root="src/Host.Tests/bin/TestRuns";
  mkdirSync(root,{recursive:true});
  const dir = mkdtempSync(join(root, "mh-recovery-"));
  const file = join(dir, "db.dump");
  try {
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
    sql("update projects set anonymous_viewer=false,public_address=null where anonymous_viewer");
    assert.notEqual(sql(inventory),state);
    await withDatabase(issuer,async ({container:target,port,sql:targetSql})=>{
      const start = Date.now();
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
      env.Identity__AllowPublicViewing = "false";
      await restart();
      assert.equal((await fetch(publicUrl)).status, 404);
      assert.equal((await request(query, service)).status, 404);
      assert.equal(restore("select count(*) from public_approvals"),"0");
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
      checkDays(restore);
      assert.equal((await request(query, signingIn)).data.points[0].value, 25);
      console.log("Isolated recovery bytes",{archiveBytes,restoredDatabaseAndWal,afterRestart:disk()});
      env.Identity__AllowPublicViewing = "true";
      await restart();
      assert.equal((await fetch(publicUrl)).status, 404);
      console.log(
        "Restored inventory, independent quarantine and reference sum passed in",
        Date.now() - start,
        "ms",
      );
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
