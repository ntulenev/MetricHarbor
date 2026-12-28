import assert from "node:assert/strict";
import { checkDays } from "./daily-totals.mjs";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, mkdtempSync, rmSync, mkdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { isolated, withDatabase } from "../build/isolated.mjs";
const docker = (...args) => execFileSync("docker", args, { windowsHide: true });
const inventory = [
  "schema_history",
  "users",
  "projects",
  "memberships",
  "integration_grants",
  "grant_datasets",
  "datasets",
  "dataset_schemas",
  "schema_fields",
  "metric_versions",
  "dashboards",
  "dashboard_revisions",
  "observations",
  "observation_days",
  "import_batches",
  "audit_entries",
  "installation_audit",
  "widget_metrics",
]
  .map((t) => "select row_to_json(r)::text from " + t + " r order by 1;")
  .join("\n");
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
  const shared = await request(
    path + "/anonymous-viewer",
    owner,
    { enabled: true },
    store.revision,
  );
  const publicUrl = origin + "/public/v1/projects/" + shared.data.publicAddress;
  assert.equal((await fetch(publicUrl)).status, 200);
  const query = path + "/metrics/volume/values?from=2028-02-29&to=2028-03-01";
  assert.equal((await request(query, service)).data.points[0].value, 25);
  const state = sql(inventory);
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
      assert.ok(
        restore(inventory) === state,
        "Complete restored inventory differs",
      );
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
      const signingIn=await token("owner");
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
