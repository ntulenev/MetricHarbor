import {checkDays} from "./daily-totals.mjs";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFileSync, readdirSync } from "node:fs";
import { isolated } from "../build/isolated.mjs";

const migrations = "src/Persistence/Migrations/";
const scripts = readdirSync(migrations)
  .filter((f) => f.endsWith(".sql"))
  .sort();
const read = (f) => readFileSync(migrations + f, "utf8");
const project = "e8110000-0000-4000-8000-000000000001";
const quarantine=readFileSync("src/Persistence/Recovery/quarantine.sql","utf8");
const inventory = "select count(*) from observations;select count(*) from metric_versions;"+
  "select count(*) from dashboards where published=draft;select count(*) from import_batches;";
const approvalsSchema=30;
const approved="select count(*) from public_approvals a join dashboards d on d.project_id=a.project_id "+
  "and d.id=a.dashboard_id and d.published=a.revision where a.project_id='"+project+"'";
const start=Number(process.argv[2]??5);
assert.ok(Number.isInteger(start)&&start>=5&&start<scripts.length);
for (const version of Array.from({length:scripts.length-start},(_,i)=>i+start)) {
  await isolated(
    async ({ origin, sql, token }) => {
      assert.equal(+sql("select count(*) from schema_history"), scripts.length);
      assert.equal(
        sql("select coalesce(public_address::text,'private') from projects where slug='engineering'"),
        version>=approvalsSchema?project:"private",
      );
      const retained=version>=approvalsSchema?"1":"0";
      assert.equal(sql("select count(*) from public_approvals"),retained);
      assert.equal(sql(approved),retained);
      assert.equal(sql(inventory),"84\n6\n2\n2");
      checkDays(sql);
      const response = await fetch(origin+"/api/v1/projects/"+project+"/dashboards", {
        headers:{authorization:"Bearer "+await token("reader")},
      });
      assert.equal(response.status,200);
      assert.equal((await response.json()).length,1);
      sql("delete from schema_history where version=3");
      assert.equal((await fetch(origin + "/health/ready")).status, 503);
    },
    async ({ env, dll, sql }) => {
      const migrate = () =>
        promisify(execFile)("dotnet", [dll, "migrate"], {
          env,
          windowsHide: true,
        });
      // Match the migrator transaction. Migration 020 takes a table lock for its backfill.
      sql(
        "begin; create table schema_history(version int primary key);\n" +
          scripts
            .slice(0, version)
            .map(
              (f, i) =>
                read(f) +
                "\ninsert into schema_history values (" +
                (i + 1) +
                ");",
            )
            .join("\n") + "\ncommit;",
      );
      // The demo uses explicit columns common to all these ledgers. Keep its guard specific to this fixture.
      const sample=readFileSync("src/Persistence/Demo/setup.sql","utf8");
      const guard="array(select generate_series(1,"+scripts.length+"))";
      assert.equal(sample.split(guard).length,2,"Expected a single current schema guard in the demo");
      const fixture=sample.replace(guard,"array(select generate_series(1,"+version+"))");
      sql(fixture);
      sql("insert into integration_grants(project_id,id,subject,profile,expires,author) "+
        "select p.project_id,gen_random_uuid(),'fixture','viewer',now()+interval '1 day',u.id "+
        "from projects p cross join users u where p.slug='engineering' and u.portal;"+
        "insert into grant_datasets select g.project_id,g.id,d.id from integration_grants g "+
        "join datasets d on d.project_id=g.project_id;");
      if (version>=6) sql("update projects set anonymous_viewer=true"+
        (version>=7?", public_address=project_id":"")+" where slug='engineering'");
      // Only upgrades crossing 030 retire legacy links. Later installations have revision approvals.
      if(version>=approvalsSchema){
        sql("insert into public_approvals(project_id,dashboard_id,revision,approved_by) "+
          "select d.project_id,d.id,d.published,u.id from dashboards d cross join users u "+
          "where d.project_id='"+project+"' and u.portal");
        assert.equal(sql(approved),"1");
      }
      sql("create database restored template postgres");
      const restored = input => sql("\\connect restored\n"+input);
      const retire = "\\set restored_database restored\n"+quarantine;
      restored(retire);
      restored(retire);
      assert.equal(restored(inventory),"84\n6\n2\n2");
      assert.equal(restored("select count(*) from integration_grants where not revoked"),"0");
      if(version>=6) assert.equal(restored("select count(*) from projects where anonymous_viewer"),"0");
      assert.equal(restored("select count(*) from audit_entries where actor='recovery'"),version>=6?"2":"1");
      assert.equal(restored("select max(version) from schema_history"),String(version));
      await promisify(execFile)("dotnet",[dll,"migrate"],{
        env:{...env, Database__Connection:env.Database__Connection.replace("Database=postgres","Database=restored")},
        windowsHide:true,
      });
      assert.equal(restored(inventory),"84\n6\n2\n2");
      checkDays(restored);
      assert.equal(restored("select count(*) from projects where public_address is not null"),"0");
      assert.equal(restored("select count(*) from public_approvals"),"0");
      if (version === 5) {
        sql("alter table projects add column public_address uuid");
        await assert.rejects(migrate());
        assert.equal(sql("select count(*) from schema_history"), "5");
        assert.equal(
          sql(
            "select count(*) from information_schema.columns where table_name='projects' and column_name='anonymous_viewer'",
          ),
          "0",
        );
        sql("alter table projects drop column public_address");
      }
      if(version===19){
        // Pause inside the migration transaction after the backfill and before commit.
        sql(`create function pause_ledger() returns trigger language plpgsql as $pause$
            begin perform pg_sleep(60); return new; end $pause$;
          create trigger pause_ledger after insert on schema_history
          for each row when(new.version=20) execute function pause_ledger();`);
        const interrupted=migrate().then(()=>false,()=>true);
        let cancelled=false;
        for(let n=0;n<100&&!cancelled;n++){
          await new Promise(resolve=>setTimeout(resolve,150));
          cancelled=sql("select pg_cancel_backend(pid) from pg_stat_activity "+
            "where datname=current_database() and wait_event='PgSleep' and pid<>pg_backend_pid()")==="t";
        }
        assert.ok(await interrupted);
        assert.ok(cancelled);
        assert.equal(sql("select max(version) from schema_history"),"19");
        assert.equal(sql("select to_regclass('observation_days') is null"),"t");
        assert.equal(sql(inventory),"84\n6\n2\n2");
        sql("drop trigger pause_ledger on schema_history; drop function pause_ledger()");
        console.log("Cancelled the 020 commit and verified transactional rollback");
      }
      await Promise.all([migrate(), migrate()]);
      sql("delete from schema_history where version=3");
      await assert.rejects(migrate(), /incomplete/);
      sql("insert into schema_history values(3)");
    },
  );
  console.log("Upgrade from", version, "and migration serialization passed");
}
