// Opt-in destructive tests run only inside isolated()'s disposable database.
import { createHash, randomUUID as uid } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { cpus, totalmem, availableParallelism, platform, release } from "node:os";
import assert from "node:assert/strict";
import { isolated } from "./isolated.mjs";
import {expectedLedger,quantity} from "./reference-values.mjs";
import {evidenceIdentity} from "./capacity-controls.mjs";
import {harnessIdentity,liveHost,remoteOrigins} from "./capacity-host.mjs";
import {workloadCases} from "./usage-values.mjs";

const label=process.env.HARBOR_CAPACITY_LABEL;
if(label) assert.match(label,/^[a-zA-Z0-9_-]{1,48}$/);
const output = "src/Host.Tests/bin/TestRuns/capacity-1.1"+(label?"-"+label:"");
mkdirSync(output, { recursive: true });
const reuse = process.argv.includes("--reuse");
const trace=process.env.HARBOR_TRACE==="1";
const profile=process.env.HARBOR_PROBE || (trace?(process.env.HARBOR_SHARED_WAVE==="1"?"extended":"baseline"):null);
const usageMatrix = process.argv.includes("--usage-matrix");
const sameUi = process.argv.includes("--same-ui");
const jobs = process.argv.includes("--job-interference");
const repeatPeak = process.argv.includes("--repeat-peak");
if (process.argv.some(arg => arg.startsWith("--also="))) workloadCases(process.argv);
if (repeatPeak) {
  assert.ok(usageMatrix && label?.startsWith("usage-repeat") && !jobs &&
    !process.argv.includes("--compare-viewer") && !process.argv.includes("--workload-review"),
    "Use a separate usage-repeat label and a standalone matrix");
}
const usageTelemetry = usageMatrix && !!process.env.HARBOR_COUNTERS && !process.argv.includes("--compare-viewer");
if (jobs) {
  assert.ok(usageMatrix && label?.startsWith("usage-jobs") && !process.argv.includes("--compare-viewer") &&
    !process.argv.includes("--workload-review"), "Use a separate usage-jobs label and a standalone matrix");
}
if(process.argv.includes("--workload-review")){
  assert.ok(usageMatrix && !process.argv.includes("--compare-viewer"),
    "Workload review requires a standalone usage matrix");
}
if (sameUi) {
  assert.ok(process.argv.indexOf("--same-ui") < process.argv.indexOf("--compare-viewer"),
    "Place --same-ui before --compare-viewer");
}
if (process.argv.includes("--mixed-only")) {
  const flag = process.argv.indexOf("--mixed-only");
  assert.ok(flag < process.argv.indexOf("--compare-viewer"), "Place --mixed-only before --compare-viewer");
}
if (process.argv.includes("--compare-viewer")) {
  assert.ok(usageMatrix && label?.startsWith("usage-compare"),
    "Use a separate usage-compare label with --reuse --usage-matrix");
}
if (usageMatrix) {
  assert.ok(reuse && process.env.HARBOR_DLL && label?.startsWith("usage") && !process.argv.includes("--seed"),
    "Use a separate usage label with a restored seed and its published application");
  assert.ok(!profile && !trace && !process.env.HARBOR_BROWSER_ENDPOINT, "Use a dedicated local matrix run");
  process.env.HARBOR_PROBE = "usage";
  process.env.HARBOR_DISTINCT = "1";
}
if(profile || trace){
  assert.ok(reuse && process.env.HARBOR_BROWSER_WAVE==="1" && process.env.HARBOR_BACKUP_WAVE==="1",
    "Diagnostics require a restored ten-reader backup workload");
  assert.ok(["sentinels","baseline","extended"].includes(profile));
  if(profile==="sentinels" || profile==="extended")assert.equal(process.env.HARBOR_SHARED_WAVE,"1");
  if(profile==="baseline")assert.notEqual(process.env.HARBOR_SHARED_WAVE,"1");
}
const report = reuse
  ? JSON.parse(readFileSync(output + "/report.json", "utf8"))
  : {};
// Never combine an interrupted run with percentiles from an earlier host.
if (reuse) {
  report.seedBuild??=report.build;
  // Keep the previous attempt, even if a timing or correctness check failed.
  if(report.measuredTag || report.restoreMs) {
    mkdirSync(output+"/history",{recursive:true});
    writeFileSync(output+"/history/"+uid()+".json",JSON.stringify(report),{flag:"wx"});
  }
  const seed = new Set([
    "seedBuild", "fixture", "seedHarness",
    "environment", "createMs", "ingest", "relations", "replay", "backupMs",
  ]);
  for (const key of Object.keys(report)) if (!seed.has(key)) delete report[key];
}
const record = (key, result) => {
  report[key] = result;
  writeFileSync(output + "/report.json", JSON.stringify(report, null, 2));
  console.log(key, JSON.stringify(result).slice(0, 320));
};
if(!reuse)record("fixture","distinct-v2");
else assert.equal(report.fixture,"distinct-v2","Seed the distinct reference workload first");
import {publishManifest} from "./publish-manifest.mjs";
import {dirname as binaryDirectory} from "node:path";
const binary=process.env.HARBOR_DLL||"src/MetricHarbor/bin/Debug/net10.0/MetricHarbor.dll";
const harness=harnessIdentity();
const build={commit:reuse?report.seedBuild.commit:harness.commit,
  published:!!process.env.HARBOR_DLL,sha256:createHash("sha256").update(readFileSync(binary)).digest("hex"),
  manifest:publishManifest(binaryDirectory(binary))};
if(reuse) evidenceIdentity(build,report.seedBuild);
record(reuse?"harness":"seedHarness",harness);
record("build",build);
const docker = (...args) =>
  execFileSync("docker", args, { encoding: "utf8", windowsHide: true }).trim();
const day = 86400000;
const start = Date.UTC(2026, 0, 1);
const date = (i) => new Date(start + i * day).toISOString().slice(0, 10);
const countDays = 1096;
const dimensions = {
  projects: 10,
  datasets: 15,
  days: countDays,
  rows: 20,
  widgets: 8,
};
const quantiles = (samples) => {
  const values = [...samples].sort((a, b) => a - b);
  const at = (p) => Math.round(values[Math.ceil(values.length * p) - 1]);
  return { n: values.length, p50: at(0.5), p95: at(0.95), p99: at(0.99) };
};
const ticks = () => performance.now();
const sleep = (n) => new Promise((resolve) => setTimeout(resolve, n));
const batches = [];
const projects = [];
const rows = (project,dataset,offset,length)=>Array.from({ length }, (_, n) => {
  const i=offset+n;
  return {
    observedAt: date(Math.floor(i / 20)) + "T08:00:00Z",
    lane: "lane" + (i % 20),
    count: quantity(project,dataset,Math.floor(i/20),i%20),
  };
});
const ledger = `select count(*),sum((payload->'count'->>'Text')::numeric) from observations`;
const sizes = `select json_agg(row_to_json(s)) from (select relname,
  pg_relation_size(relid) as heap,pg_indexes_size(relid) as indexes,
  pg_total_relation_size(relid)-pg_relation_size(relid)-pg_indexes_size(relid) as other
  from pg_stat_user_tables order by relname) s`;
await isolated(
  async ({ origin, token, sql, container, restart, env, pid }) => {
    if(reuse) {
      if (sameUi || usageTelemetry) sql("create extension if not exists pg_stat_statements");
      if (usageMatrix) record("diagnostic", {profile:jobs ? "job-interference" : repeatPeak ? "repeat-peak" : sameUi ? "reporting" :
        process.argv.includes("--workload-review") ? "workload" : "usage", trace:false, identities:25});
      if(trace || profile){
        sql("create extension if not exists pg_stat_statements");
        record("diagnostic",{profile,trace,identities:process.env.HARBOR_DISTINCT==="1"?10:1});
      }
      const current=(await (await fetch(origin+"/version")).json()).tag;
      evidenceIdentity(build,report.seedBuild,report.environment.tag,current);
      record("measuredTag",current);
      record("liveHost",await liveHost({pid,sql,docker,container,env,output}));
    }
    let expires = 0,
      credential;
    async function api(
      path,
      body,
      rev,
      method = body ? "POST" : "GET",
      viewer = false,
    ) {
      if (ticks() > expires) {
        credential = await Promise.all(
          ["owner", "reader"].map((id) => token(id)),
        );
        expires = ticks() + 480000;
      }
      const response = await fetch(origin + "/api/v1" + path, {
        method,
        headers: {
          authorization: "Bearer " + credential[viewer ? 1 : 0],
          "content-type": "application/json",
          ...(rev ? { "if-match": '"' + rev + '"' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const result = await response.json();
      if (!response.ok)
        throw Error(
          path + " " + response.status + " " + JSON.stringify(result),
        );
      return result;
    }
    if (reuse)
      sql(
        "update users set issuer=current_setting('metricharbor.demo_issuer')",
      );
    const admin = (await api("/me")).account.id;
    const reader = (await api("/me", null, null, "GET", true)).account.id;
    const size = () => JSON.parse(sql(sizes));
    const usage = () => ({
      db: Number(sql("select pg_database_size(current_database())")),
      wal: Number(sql("select sum(size) from pg_ls_waldir()")),
      temp: Number(
        sql(
          "select temp_bytes from pg_stat_database where datname=current_database()",
        ),
      ),
      disk: docker("exec", container, "df", "-k", "/var/lib/postgresql/data")
        .split("\n")
        .at(-1),
    });
    if (!reuse)
      record("environment", {
        tag: (await (await fetch(origin + "/version")).json()).tag,
        dimensions,
        postgres: sql("show server_version"),
        cpu: cpus()[0].model,
        logical: cpus().length,
        totalMemory:totalmem(),parallelism:availableParallelism(),
        os:platform()+" "+release(),node:process.version,
        databaseConfig:JSON.parse(sql(`select json_object_agg(name,setting||coalesce(unit,'')) from pg_settings
          where name in ('shared_buffers','work_mem','max_connections','effective_cache_size','max_worker_processes')`)),
        databaseLimits:docker("exec",container,"sh","-c","cat /sys/fs/cgroup/cpu.max /sys/fs/cgroup/memory.max 2>/dev/null || echo unknown"),
        volume:docker("exec",container,"stat","-f","-c","%T","/var/lib/postgresql/data"),
        schema: sql("select max(version) from schema_history"),
        runtime: execFileSync("dotnet", ["--version"], {
          encoding: "utf8",
        }).trim(),
        postgresImage: docker("inspect", "--format", "{{.Image}}", container),
        initial: usage(),
      });
    const create = async (index) => {
      const project = await api("/projects", {
        name: "Group " + index,
        slug: "group" + index,
        admin,
      });
      const p = "/projects/" + project.id;
      await api(p + "/members/" + reader, { role: "viewer" }, 1, "PUT");
      const datasets = [],
        metrics = [],
        boards = [];
      for (let i = 0; i < 15; i++) {
        const key = "events_" + String(i).padStart(2, "0");
        const ds = await api(p + "/datasets", {
          key,
          name: "Events " + i,
          timeZone: "UTC",
          grain: "instant",
          fields: [
            {
              key: "lane",
              name: "Lane",
              type: "text",
              required: true,
              keyPart: true,
            },
            {
              key: "count",
              name: "Count",
              type: "number",
              required: true,
              keyPart: false,
            },
          ],
        });
        datasets.push(ds.id);
        metrics.push(
          await api(p + "/metrics", {
            key,
            name: "Events " + i,
            description: "Synthetic daily counts",
            owner: "editor",
            datasetId: ds.id,
            valueField: "count",
            aggregation: "sum",
            unit: "events",
            precision: 0,
            dimensions: ["lane"],
          }),
        );
      }
      for (let i = 0; i < 15; i++) {
        const name = "Overview " + i;
        const b = await api(p + "/dashboards", { name });
        const path = p + "/dashboards/" + b.id;
        const widgets = Array.from({ length: 8 }, (_, n) => ({
          id: uid(),
          title: "Events " + n,
          type: n === 0 ? "kpi" : n % 2 ? "line" : "bar",
          metricId: metrics[(Math.floor(i / 2) + n) % 15].id,
          metricVersion: 1,
          layout: {
            x: (n % 2) * 6,
            y: Math.floor(n / 2) * 5,
            width: 6,
            height: 5,
          },
          interval: n === 0 ? "total" : i % 2 ? "month" : "day",
        }));
        const design = {
          name,
          from: date(i % 2 ? 0 : 1006),
          to: date(1096),
          pages: [
            {
              id: uid(),
              name: "Activity",
              sections: [{ id: uid(), name: "Totals", widgets }],
            },
          ],
        };
        await api(path + "/draft", design, 1, "PUT");
        const state = await api(path + "/publish", {}, 2);
        boards.push({
          path,
          widgets,
          id: b.id,
          revision: state.revision,
          from: design.from,
          to: design.to,
        });
      }
      return { p, index, id: project.id, datasets, boards };
    };
    const upload = (g, n, batch) =>
      api(g.p + "/datasets/" + g.datasets[n] + "/imports", batch);
    const delivery = (rows, batchId = uid()) => ({
      batchId,
      schemaVersion: 1,
      rows,
    });
    if (!reuse) {
      const created = ticks();
      projects.push(
        ...(await Promise.all(Array.from({ length: 10 }, (_, i) => create(i)))),
      );
      record("createMs", Math.round(ticks() - created));
      for (const g of projects) {
        const group = [];
        for (let n = 0; n < 15; n++)
          for (let i = 0; i < countDays*20; i += 1000)
            group.push({g,n,offset:i,count:Math.min(1000,countDays*20-i),id:uid()});
        batches.push(group);
      }
      const receipts=new Map();
      const load = async (replay) => {
        const begin = ticks();
        const times = [];
        await Promise.all(
          batches.map(async (group) => {
            for (const { g, n, offset, count, id } of group) {
              const data=delivery(rows(g.index,n,offset,count),id);
              const before = ticks();
              const receipt = await upload(g, n, data);
              assert.equal(receipt.inserted, data.rows.length);
              times.push(ticks() - before);
              if(replay)assert.deepEqual(receipt,receipts.get(id));
              else receipts.set(id,receipt);
              if (times.length % 500 === 0)
                console.log("Batches", times.length);
            }
          }),
        );
        const ms = Math.round(ticks() - begin);
        assert.equal(sql(ledger),expectedLedger());
        assert.equal(sql("select count(*) from import_batches"), "3300");
        record(replay ? "replay" : "ingest", {
          ms,
          rowsPerSecond: Math.round(3288000000 / ms),
          latency: quantiles(times),
          storage: usage(),
        });
      };
      await load(false);
      record("relations", size());
      await load(true);
      sql(
        "analyze observations;analyze datasets;analyze dashboards;analyze metric_versions;",
      );
      const capture = ticks();
      docker(
        "exec",
        container,
        "pg_dump",
        "-U",
        "postgres",
        "-Fc",
        "-Z",
        "1",
        "-f",
        "/tmp/harbor.dump",
        "postgres",
      );
      docker("cp", container + ":/tmp/harbor.dump", output + "/harbor.dump");
      writeFileSync(output + "/projects.json", JSON.stringify(projects));
      record("backupMs", Math.round(ticks() - capture));
    } else
      projects.push(
        ...JSON.parse(readFileSync(output + "/projects.json", "utf8")),
      );
    if (process.argv.includes("--seed")) return;
    await (
      await import("./measure.mjs")
    ).measure({
      origin,
      token,
      sql,
      container,
      restart,
      projects,
      api,
      upload,
      delivery,
      rows,
      date,
      record,
      size,
      usage,
      docker,
      ticks,
      sleep,
      quantiles,
      usageMatrix,
      ledger,
      output,
      env,
    });
  },
  reuse
    ? async ({ container }) => {
        const begin = ticks();
        docker("cp", output + "/harbor.dump", container + ":/tmp/harbor.dump");
        docker(
          "exec",
          container,
          "pg_restore",
          "-U",
          "postgres",
          "-d",
          "postgres",
          "--exit-on-error",
          "/tmp/harbor.dump",
        );
        record("restoreMs", Math.round(ticks() - begin));
      }
    : undefined,
  {...remoteOrigins(process.env),statistics:!!profile || trace || sameUi || usageTelemetry},
);
