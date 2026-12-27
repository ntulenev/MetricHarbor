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
const project = "da49949f-4763-4f4d-a8bb-f7111fbc5de0";
for (const version of [5, 6]) {
  await isolated(
    async ({ origin, sql }) => {
      assert.equal(+sql("select count(*) from schema_history"), scripts.length);
      assert.equal(
        sql("select coalesce(public_address::text,'private') from projects"),
        version === 6 ? project : "private",
      );
      sql("delete from schema_history where version=3");
      assert.equal((await fetch(origin + "/health/ready")).status, 503);
    },
    async ({ env, dll, sql }) => {
      const migrate = () =>
        promisify(execFile)("dotnet", [dll, "migrate"], {
          env,
          windowsHide: true,
        });
      sql(
        "create table schema_history(version int primary key);\n" +
          scripts
            .slice(0, version)
            .map(
              (f, i) =>
                read(f) +
                "\ninsert into schema_history values (" +
                (i + 1) +
                ");",
            )
            .join("\n"),
      );
      sql(`insert into projects(project_id,slug,name,archived,revision)
      values ('${project}','synthetic','Synthetic',false,1)`);
      if (version === 6) sql("update projects set anonymous_viewer=true");
      else {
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
      await Promise.all([migrate(), migrate()]);
      sql("delete from schema_history where version=3");
      await assert.rejects(migrate(), /incomplete/);
      sql("insert into schema_history values(3)");
    },
  );
  console.log("Upgrade from", version, "and migration serialization passed");
}
