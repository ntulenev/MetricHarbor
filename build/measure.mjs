import {randomBytes,randomUUID} from "node:crypto";
import {resolve} from "node:path";
import {cpus} from "node:os";
import {mkdirSync,writeFileSync} from "node:fs";
import {stat,readdir} from "node:fs/promises";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { chromium } from "@playwright/test";
import {schedule,checkWaves,writerStats,sentinels} from "./capacity-controls.mjs";
import {browserProbe,clockOffset,linkRequests,replayComponents} from "./navigation-trace.mjs";
import {collectTelemetry} from "./capacity-telemetry.mjs";
import { invoke } from "../tests/invoke.mjs";
import {checkReadings,reference,dayTotal,expectedLedger,checkDisplayed,checkTotal,intersections,assessment} from "./reference-values.mjs";

// Host-wide counters include competing work. Snapshot around the measured waves,
// excluding the warm-up and any wait for a backup after the last validation.
function hostTime(){
  let busy=0,idle=0;
  for(const {times} of cpus()){
    busy+=times.user+times.nice+times.sys+times.irq;
    idle+=times.idle;
  }
  return {busy,idle};
}

function busyPercent(before,after){
  const busy=after.busy-before.busy;
  const total=busy+after.idle-before.idle;
  return total>0?Math.round(busy*1000/total)/10:null;
}

export async function measure({
  container,
  origin,
  token,
  sql,
  output,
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
  env,
}) {
  // Start the queue and wait for the lease before timing clients. Synchronous docker
  // sampling during a wave would otherwise inflate the browser measurements.
  let drill;
  // Sample outside browser waves. The disposable container includes PostgreSQL and psql.
  function pressure(before){
    const now=JSON.parse(sql(`select json_build_object(
      'databaseBytes',pg_database_size(current_database()),
      'walBytes',pg_wal_lsn_diff(pg_current_wal_insert_lsn(),'0/0'),
      'tempBytes',temp_bytes,'batches',(select count(*) from import_batches),
      'queued',(select count(*) from project_jobs where stage='queued'),
      'working',(select count(*) from project_jobs where stage='working'))
      from pg_stat_database where datname=current_database()`));
    const stats=docker("exec",container,"sh","-c","cat /sys/fs/cgroup/cpu.stat /sys/fs/cgroup/io.stat 2>/dev/null || true");
    const cpu=/^usage_usec (\d+)/m.exec(stats);
    now.databaseCpuMs=cpu?Math.round(Number(cpu[1])/1000):null;
    for(const key of ["rbytes","wbytes"]){
      const values=[...stats.matchAll(new RegExp(key+"=(\\d+)","g"))];
      now[key]=values.length?values.reduce((sum,m)=>sum+Number(m[1]),0):null;
    }
    if(!before)return now;
    const delta=Object.fromEntries(Object.keys(now).map(k=>
      [k,now[k]==null||before[k]==null?null:now[k]-before[k]]));
    return {before,after:now,delta};
  }
  const peak={samples:0};
  let sampling=false;
  async function sampleStorage(){
    if(sampling)return;
    sampling=true;
    try{
      const {stdout}=await promisify(execFile)("docker",["exec",container,"psql","-U","postgres","-XAt","-c",
        `select pg_database_size(current_database()),(select sum(pg_indexes_size(relid)) from pg_stat_user_tables),
          (select sum(size) from pg_ls_waldir()),(select coalesce(sum(size),0) from pg_ls_tmpdir()),
          (select count(*) from pg_stat_activity where wait_event_type='Lock')`],{windowsHide:true});
      const [db,indexes,wal,temp,blocked]=stdout.trim().split("|").map(Number);
      let scratch=0,packages=0;
      for(const path of await readdir(output,{recursive:true})){
        const item=await stat(resolve(output,path)).catch(()=>null);
        if(!item?.isFile())continue;
        if(path.endsWith(".mhb"))packages+=item.size;
        else scratch+=item.size;
      }
      const values={db,indexes,wal,temp,blocked,scratch,packages,combined:db+wal+temp+scratch+packages};
      for(const [key,value] of Object.entries(values))peak[key]=Math.max(peak[key]||0,value);
      peak.samples++;
    }catch{peak.failed=(peak.failed||0)+1;}
    finally{sampling=false;}
  }
  async function snapshot(sample,project,intervals){
    const owner=sql("select id from users where portal");
    await api(project.p+"/workspace/grant-backup/"+randomUUID(),{id:owner});
    const before=usage();
    const start=ticks();
    const {id}=await api(project.p+"/workspace/backup/"+randomUUID(),{});
    const dir=resolve(output,"archive-"+id);
    mkdirSync(dir);
    const workerEnv={...process.env,HARBOR_TEST_CONTAINER:container,HARBOR_BACKUP_DIR:dir,HARBOR_BACKUP_SPOOL:dir,
      HARBOR_BACKUP_KEY:randomBytes(32).toString("base64")};
    const worker=async()=>promisify(execFile)(process.execPath,["build/backup-worker.mjs","--once","--measure"],{
      windowsHide:true,env:workerEnv
    });
    let finished=false;
    const completion=worker().catch(e=>e).finally(()=>{
      finished=true;
    });
    const info=async jobId=>(await api(project.p+"/workspace/backups")).jobs.find(job=>job.id===jobId);
    for(let n=0;n<240&&!finished;n++){
      if((await info(id)).stage==="working")break;
      await sleep(250);
    }
    const overlap=!finished;
    drill=async()=>{
      const restore=(action)=>api(project.p+"/workspace/"+action+"/"+randomUUID(),{
        id,name:"Recovery exercise",slug:"recovery-exercise"
      });
      const query="/metrics/events_00/values?interval=day&from="+date(1097)+"&to="+date(1098);
      const marker={...rows(0,0,0,1)[0],observedAt:date(1097)+"T08:00:00Z",count:17};
      const challenge=delivery([marker]);
      const receipt=await upload(project,0,challenge);
      assert.equal(receipt.inserted,1);
      assert.deepEqual(await upload(project,0,challenge),receipt);
      assert.equal((await api(project.p+query)).points[0].exactValue,"17");
      const began=ticks();
      const verification=await restore("verify");
      await worker();
      assert.equal((await info(verification.id)).stage,"complete");
      const verified=ticks();
      const task=await restore("recover");
      await worker();
      const copy=await info(task.id);
      assert.equal(copy.stage,"complete");
      const path="/projects/"+copy.result.project;
      const boards=await api(path+"/dashboards");
      assert.equal(boards.length,15);
      const points=await api(path+"/metrics/events_00/values?from="+date(0)+"&to="+date(1));
      assert.equal(points.points[0].exactValue,"210");
      assert.equal((await api(path+query)).points.length,0);
      const usable=ticks();
      const later=+sql("select count(*) from import_batches where project_id='"+project.id+
        "' and at>(select (result->>'cutoff')::timestamptz from project_jobs where id='"+id+"')");
      assert.ok(later>0);
      const idCopy=copy.result.project;
      assert.match(idCopy,/^[a-f0-9-]{36}$/);
      const copyLedger=sql(ledger+" where project_id='"+idCopy+"'");
      assert.equal(copyLedger,sql(ledger+" where project_id='"+project.id+
        "' and observed_at<'"+date(1097)+"'"));
      assert.equal(sql(dailyLedger+" where project_id='"+idCopy+"'"),copyLedger);
      const access=sql(`select not anonymous_viewer and public_address is null
        and (select count(*) from memberships where project_id=p.project_id)=1
        and exists(select from memberships where project_id=p.project_id and role='admin')
        and not exists(select from integration_grants where project_id=p.project_id)
        from projects p where project_id='${idCopy}'`);
      assert.equal(access,"t");
      const restoredBatches=+sql(`select count(*) from import_batches where project_id='${idCopy}'`);
      assert.equal(restoredBatches,+sql(`select result#>>'{counts,import_batches}' from project_jobs where id='${id}'`));
      assert.equal(sql(`select count(*) from import_batches where project_id='${idCopy}'
        and at>(select (result->>'cutoff')::timestamptz from project_jobs where id='${id}')`),"0");
      record("restoreDrill",{excludedMarker:true,verifyMs:Math.round(verified-began),usableMs:Math.round(usable-verified),
        batchesAfterCutoff:later,restoredBatches,copyLedger,private:true,storage:usage()});
    };
    return async()=>{
      const result=await completion;
      if(result instanceof Error)throw result;
      // The worker writes a final human-readable status after the machine-readable timing.
      const timings=result.stdout.split(/\r?\n/).filter(line=>line.startsWith('{"captureStarted":'));
      assert.equal(timings.length,1,"Expected a single measured backup capture");
      const capture=JSON.parse(timings[0]);
      assert.ok(capture.captureEnded>capture.captureStarted);
      assert.ok(capture.snapshotMs>0 && capture.rowsMs>=0 && capture.checksMs>=0);
      const {captureStarted,captureEnded,...phases}=capture;
      intervals.push({start:capture.captureStarted-performance.timeOrigin,
        end:capture.captureEnded-performance.timeOrigin,project:project.index});
      const wallMs=Math.round(ticks()-start);
      const details=JSON.parse(sql("select json_build_object('stage',stage,'bytes',result->>'bytes',"+
        "'rows',result#>>'{counts,observations}','elapsedMs',extract(epoch from updated_at-created_at)*1000,"+
        "'queueMs',extract(epoch from (started_at-created_at))*1000) from project_jobs where id='"+id+"'"));
      record(sample+"-backup",{...details,overlap,wallMs,phases,before,after:usage()});
      assert.equal(details.stage,"complete");
      assert.ok(+details.rows>=328800);
    };
  }
  sql("analyze;");
  assert.equal(sql(ledger),expectedLedger());
  const expected = [10, 150, 150, 150, 150, 20, 3300];
  const objects = [
    "projects",
    "datasets",
    "dashboards",
    "dataset_schemas",
    "metric_versions",
    "memberships",
    "import_batches",
  ];
  const counts = sql(
    objects.map((table) => "select count(*) from " + table + ";").join("\n"),
  )
    .split(/\s+/)
    .map(Number);
  assert.deepEqual(counts, expected);
  assert.equal(
    sql(
      "select count(*) from dashboards where draft<>published or published is null",
    ),
    "0",
  );
  assert.equal(
    sql(
      "select count(*) from integration_grants where not revoked;select count(*) from projects where anonymous_viewer;",
    ),
    "0\n0",
  );
  record("reconciliation", {
    counts,
    observations: sql(ledger),
    audit: sql("select count(*) from audit_entries"),
  });
  const g = projects[0];
  const plan = sql(`explain (analyze,buffers,format json)
    select date_trunc('month',observed_at at time zone 'UTC'),sum((payload->'count'->>'Text')::numeric)
    from observations where project_id='${g.id}' and dataset_id='${g.datasets[1]}'
    and observed_at>='2026-01-01' and observed_at<'2029-01-01' group by 1`);
  record("plan", JSON.parse(plan)[0]);
  // Compare the same UTC month buckets on raw and materialized inputs. Keep the
  // plan probes outside timed navigation, and check the whole ledger again after writes.
  const dailyPlan=JSON.parse(sql(`explain (analyze,buffers,format json)
    select date_trunc('month',day::timestamp),sum(amount) filter (where field<>'')
    from observation_days where project_id='${g.id}' and dataset_id='${g.datasets[1]}'
    and field in ('','count') and day>='2026-01-01' and day<'2029-01-01' group by 1`))[0];
  const planStats=plan=>({
    executionMs:plan["Execution Time"],
    blocks:plan.Plan["Shared Hit Blocks"]+plan.Plan["Shared Read Blocks"],
    months:plan.Plan["Actual Rows"]
  });
  const dailyLedger=`select sum(samples) filter(where field=''),
    sum(amount) filter(where field='count') from observation_days`;
  assert.equal(sql(dailyLedger),expectedLedger());
  assert.equal(planStats(dailyPlan).months,36);
  record("monthlyAggregation",{raw:planStats(JSON.parse(plan)[0]),daily:planStats(dailyPlan),
    bytes:Number(sql("select pg_total_relation_size('observation_days')"))});
  const remote=process.env.HARBOR_BROWSER_ENDPOINT;
  const profile=process.env.HARBOR_PROBE;
  const traced=process.env.HARBOR_TRACE==="1";
  const distinct=process.env.HARBOR_DISTINCT==="1";
  assert.ok(!distinct || profile,"Distinct readers require an explicit diagnostic profile");
  if(distinct){
    const accounts=new Set();
    const roster=await api("/projects");
    const revision=new Map(roster.map(p=>[p.id,p.revision]));
    const readers=usageMatrix?25:projects.length;
    for(let n=0;n<readers;n++){
      const credential=await token("reader-"+n);
      const self=await fetch(origin+"/api/v1/me",{headers:{authorization:"Bearer "+credential}});
      assert.equal(self.status,200);
      const id=(await self.json()).account.id;
      assert.ok(id && !accounts.has(id),"Each test reader must have a separate account");
      accounts.add(id);
      for(const p of projects){
        const next=await api(p.p+"/members/"+id,{role:"viewer"},revision.get(p.id),"PUT");
        revision.set(p.id,next.revision);
      }
    }
  }
  if(usageMatrix){
    assert.ok(distinct && profile==="usage");
    const {runUsageMatrix}=await import("./usage-matrix.mjs");
    await runUsageMatrix({origin,api,projects,env,restart,record,upload,rows,delivery,snapshot,
      ticks,sleep,quantiles,hostTime,busyPercent,token,sql,output,container,pressure});
    assert.equal(sql(ledger),expectedLedger());
    assert.equal(sql(dailyLedger),expectedLedger());
    if(drill)await drill();
    record("usageReconciled",true);
    return;
  }
  const browser=remote?await chromium.connect(remote):await chromium.launch();
  if(remote&&!process.env.HARBOR_BROWSER_ORIGIN)throw Error("Supply a browser-visible isolated origin.");
  const browserOrigin=process.env.HARBOR_BROWSER_ORIGIN||origin;
  const screen = await browser.newPage({
    viewport: { width: 1440, height: 960 },
  });
  const fullBrowser = process.env.HARBOR_BROWSER_WAVE === "1";
  const screens = [screen];
  if (fullBrowser)
    for (let n = 1; n < projects.length; n++)
      screens.push(await browser.newPage({viewport:{width:1440,height:960}}));
  record("clients", { browsers:screens.length, api:projects.length-screens.length,remote:!!remote, browser:browser.version() });
  for(const client of screens)client.setDefaultTimeout(120000);
  const probes=traced?await Promise.all(screens.map(browserProbe)):[];
  const privateLinks=[];
  for(const client of screens)await client.addInitScript(()=>{
    window.harborLongTasks=[];
    new PerformanceObserver(list=>{
      for(const entry of list.getEntries())window.harborLongTasks.push(Math.round(entry.duration));
    }).observe({type:"longtask",buffered:true});
  });
  const login = async (target=screen) => {
    await target.goto(browserOrigin);
    await target.getByRole("link", { name: "Sign in" }).click();
    const name=distinct?"reader-"+screens.indexOf(target):"reader";
    await target.getByRole("link", { name, exact: true }).click();
    await target.getByRole("link", { name: "Group 0", exact: true }).waitFor();
  };
  const path = (p, b) => browserOrigin + "/#" + p.id + "/overview/" + b.id;
  const read = (path) => api(path, null, null, "GET", true);
  const daily = async (p, n, expected) => {
    const range = { from: date(n), to: date(n + 1) };
    const value = await read(
      p.p + "/metrics/events_00/values?" + new URLSearchParams(range),
    );
    assert.equal(value.points[0]?.value, expected);
    assert.equal(value.unit, "events");
    const remote = await invoke(
      origin,
      token,
      "reader",
      "client",
      "query_metric",
      {
        projectId: p.id,
        metricKey: "events_00",
        ...range,
      },
    );
    assert.deepEqual(remote.points, value.points);
    assert.equal(remote.version, value.version);
    assert.equal(remote.unit, value.unit);
  };
  try {
    await login();
    await screen.goto(path(g, g.boards[0]));
    await screen.locator(".kpi").waitFor();
    const ui = async (n, result) => {
      await screen.getByLabel("From", { exact: true }).fill(date(n));
      await screen.getByLabel("Until (exclusive)").fill(date(n + 1));
      await Promise.all([
        screen.waitForResponse(
          (r) =>
            (r.url().includes("/series?") || r.url().includes(g.boards[0].widgets[0].id + "/data?")) &&
            r.url().includes("from=" + date(n)),
        ),
        screen.getByRole("button", { name: "Apply filters" }).click(),
      ]);
      await screen.waitForFunction(value=>document.querySelector(".kpi")?.getAttribute("title")===value,
        result+" events");
      checkTotal(await screen.locator(".kpi").innerText(),result);
    };
    for (const n of [0, 1095, 789, 363, 364, 365]) {
      await daily(g, n, dayTotal(0,0,n));
      await ui(n, dayTotal(0,0,n));
    }
    const original = rows(0,0,364*20,1)[0];
    assert.equal(
      (await upload(g, 0, delivery([{ ...original, count: original.count+2 }]))).updated,
      1,
    );
    await daily(g, 364, dayTotal(0,0,364)+2);
    await ui(364, dayTotal(0,0,364)+2);
    for (const n of [363, 365]) {
      await daily(g, n, dayTotal(0,0,n));
      await ui(n, dayTotal(0,0,n));
    }
    await daily(projects[1], 364, dayTotal(1,0,364));
    await upload(g, 0, delivery([original]));
    await daily(g, 364, dayTotal(0,0,364));
    assert.equal(
      (
        await upload(
          g,
          0,
          delivery([{ ...original, count:1, observedAt: date(-1) + "T08:00:00Z" }]),
        )
      ).inserted,
      1,
    );
    await daily(g, -1, 1);
    await Promise.all(
      projects.map((p) => upload(p, 0, delivery(rows(p.index,0,0,100)))),
    );
    record("corrections", {
      browser: browser.version(),
      ledger: sql(ledger),
      relations: size(),
      storage: usage(),
    });
    const attempts = Number(process.env.HARBOR_ROUNDS || 10);
    const repetitions = Number(process.env.HARBOR_REPEATS || 3);
    const samples = [];
    let bytes = 0;
    async function open(p, i, render, index, wave=-1, fresh=null) {
      const screen = fresh ?? screens[fullBrowser ? index : 0];
      const probe=wave>=0?probes[index]:null;
      const b = p.boards[i];
      let begin = ticks();
      let timing,started;
      const total=reference(p.index,i%2,0,Math.floor(i/2))[0][1];
      if (render) {
        await screen.goto("about:blank");
        begin=ticks();
        await screen.goto(path(p, b));
        await screen.waitForFunction(
          () =>
            document.querySelectorAll(".plot svg").length === 7 &&
            !!document.querySelector(".kpi")&&performance.getEntriesByName("harbor-plots").length>0,
        );
        timing=await screen.evaluate(()=>({
          data:Math.round(performance.getEntriesByName("harbor-data")[0].startTime),
          plots:Math.round(performance.getEntriesByName("harbor-plots")[0].startTime),
          longTasks:window.harborLongTasks,heap:performance.memory?.usedJSHeapSize,
          observedAt:performance.now(),
          documentEnd:performance.getEntriesByType("navigation")[0]?.responseEnd,
          paint:performance.getEntriesByName("first-contentful-paint")[0]?.startTime
        }));
        started=ticks()-timing.observedAt;
        assert.ok(timing.plots>=timing.data);
        checkTotal(await screen.locator(".kpi").innerText(),total);
      } else {
        const board = await read(b.path);
        assert.equal(board.revision, b.revision);
        const data = await Promise.all(
          b.widgets.map((w) =>
            read(
              b.path +
                "/widgets/" +
                w.id +
                "/data?" +
                new URLSearchParams({
                  from: b.from,
                  to: b.to,
                  publication: b.revision,
                }),
            ),
          ),
        );
        for(const [slot,v] of data.entries()){
          assert.equal(v.unit,"events");
          assert.equal(v.version,1);
          checkReadings(v.points.map(point=>[point.date||"Total",point.value]),p.index,i,slot);
        }
        bytes += JSON.stringify(data).length;
      }
      const harnessMs=Math.round(ticks()-begin);
      const elapsed=timing?.plots??harnessMs;
      if(render)checks.push(async()=>{
        const trace=probe?linkRequests(await probe.finish(),privateLinks):undefined;
        if(trace)assert.ok(trace.plots===timing.plots && trace.data===timing.data);
        const check=await screen.evaluate(()=>{
          const tables=[...document.querySelectorAll(".widget-body details")];
          tables.forEach(d=>d.open=true);
          const versions=[...document.querySelectorAll(".widget-body > :is(details,.kpi) + small")].map(s=>s.innerText.match(/\bv(\d+)\b/)?.[1]);
          return {count:tables.length,versions,requests:performance.getEntriesByType("resource")
            .filter(r=>r.name.includes("/api/")).map(r=>[new URL(r.name).pathname.split("/").pop(),
              Math.round(r.startTime),Math.round(r.responseEnd),r.transferSize,
              Object.fromEntries(r.serverTiming.map(t=>[t.name,t.description||t.duration]))])};
        });
        assert.equal(check.count,7);
        assert.deepEqual(check.versions,Array(8).fill("1"));
        await screen.waitForFunction(()=>document.querySelectorAll(".widget-body .values table").length===7);
        const tables=screen.locator(".widget-body .values table");
        assert.deepEqual(await tables.locator("thead th:last-child").allTextContents(),Array(7).fill("events"));
        const values=await tables.evaluateAll(tables=>
          tables.map(t=>[...t.querySelectorAll("tbody tr")].map(r=>[
            r.cells[0].textContent.trim(),Number(r.cells[2].textContent.trim().replaceAll(",",""))
          ])));
        values.forEach((v,slot)=>checkDisplayed(v,p.index,i,slot+1));
        navigation.push({project:p.index,board:i,slot:index,wave,trace,start:started,end:started+elapsed,elapsed,harnessMs,...timing,requests:check.requests});
      });
      return elapsed;
    }
    const latency = [];
    const navigation=[];
    // Validate only after all browsers finish timing. A fast browser must not render
    // hundreds of table cells while its peers are still trying to draw the charts.
    const checks=[];
    const validateWave=async()=>Promise.all(checks.splice(0).map(check=>check()));
    for (let i = 0; i < 20; i++) {
      const t = ticks();
      await fetch(origin + "/health/live");
      latency.push(ticks() - t);
    }
    record("loopback", quantiles(latency));
    const plan=schedule({attempts,repetitions,fullBrowser,seed:process.env.HARBOR_SCHEDULE_SEED,
      backups:process.env.HARBOR_BACKUP_WAVE==="1",shared:process.env.HARBOR_SHARED_WAVE==="1"});
    const {modes,scenarios}=plan;
    record("schedule",plan);
    if(traced)record("clockStart",await clockOffset(screen));
    if(process.env.HARBOR_FIRST_TOUCH==="1"){
      env.Database__CacheSeries="true";
      await restart();
      await login();
      // Copy authentication cookies only. A new browser context has an empty HTTP cache.
      const fresh=await browser.newPage({viewport:{width:1440,height:960},
        storageState:await screen.context().storageState()});
      try{
        const first=await open(g,0,true,0,-1,fresh);
        await validateWave();
        const repeat=await open(g,0,true,0,-1,fresh);
        await validateWave();
        record("firstTouch",{first,repeat,cacheEnabled:true,freshContext:true});
        navigation.length=0;
      }finally{await fresh.close();}
    }
    await sampleStorage();
    const monitor=setInterval(sampleStorage,5000);
    try{
    for (const cold of modes) {
      env.Database__CacheSeries = String(!cold);
      const pid = await restart();
      await Promise.all(screens.map(login));
      const first = await open(projects[0],0,true,0);
      await validateWave();
      record(cold ? "firstPageNoCacheMs" : "firstPageAfterRestartMs",first);
      const counters = traced?null:process.env.HARBOR_COUNTERS;
      const stopTelemetry=traced?await collectTelemetry({container,pid,output,cold,counters:process.env.HARBOR_COUNTERS}):null;
      try{
      const capture = counters
        ? promisify(execFile)(
            counters,
            [
              "collect",
              "--process-id",
              String(pid),
              "--duration",
              "00:00:00:30",
              "--format",
              "csv",
              "--output",
              output + (cold ? "/disabled.csv" : "/warm.csv"),
              "--maxHistograms",
              "100",
              "--counters",
              "MetricHarbor,System.Runtime[dotnet.process.cpu.time,dotnet.process.memory.working_set,dotnet.gc.collections,dotnet.gc.heap.total_allocated]",
            ],
            { windowsHide: true },
          ).catch((error) => error)
        : null;
      for (const [i,load] of scenarios) {
          const sharedProject=load==="sameProjectBoth";
          const readers=sharedProject?projects.map(()=>projects[0]):projects;
          const concurrent=sharedProject||load==="both"||load==="imports";
          const key = [
            cold ? "uncached" : "warm",
            i ? "threeYears" : "ninetyDays",
            load,
          ].join("-");
          if(profile==="sentinels" && !sentinels.includes(key))continue;
          const wal=()=>sql("select pg_current_wal_insert_lsn()");
          const initial=wal();
          const page = [],
            paint = [],
            writes = [],
            runs = [];
          await Promise.all(readers.map((p,n)=>open(p,i,fullBrowser || n===0,n)));
          await validateWave();
          navigation.length=0;
          bytes = 0;
          let done = false;
          const imports=[],backups=[],waves=[];
          let stopped;
          async function writer() {
            while (!done) {
              const begin = ticks();
              const p = readers[writes.length % readers.length];
              const receipt = await upload(p, 1, delivery(rows(p.index,1,1095*20,20)));
              assert.equal(receipt.updated, 20);
              imports.push({start:begin,end:ticks(),project:p.index});
              writes.push(ticks() - begin);
              await sleep(Math.max(0, 1000 - (ticks() - begin)));
            }
          }
          const snapshotting=sharedProject||load==="both"||load==="backup"
            ? await snapshot(key,projects[0],backups) : null;
          const importing = concurrent ? writer() : Promise.resolve();
          const before=hostTime();
          let hostBusyPercent;
          try {
            for (let rep = 0; rep < repetitions; rep++) {
              const start = page.length;
              for (let attempt = 0; attempt < attempts; attempt++) {
                if(traced)await Promise.all(probes.map(p=>p.begin()));
                const index=waves.length, began=ticks();
                const results = await Promise.allSettled(readers.map((p,n)=>
                  open(p,i,fullBrowser || n===attempt%projects.length,n,index)));
                const end=ticks();
                const failed = results.filter(r=>r.status==="rejected");
                if(failed.length){
                  record(key,{errors:failed.length,completed:page.length,rep,attempt,
                  failures:failed.map(f=>f.reason?.name||"request"),requests:navigation});
                  throw failed[0].reason;
                }
                await validateWave();
                const times = results.map(r=>r.value);
                waves.push({index,start:began,end,checked:ticks(),plotP95:quantiles(times).p95});
                page.push(...times);
                if (fullBrowser) paint.push(...times);
                else paint.push(times[attempt%projects.length]);
              }
              runs.push(quantiles(page.slice(start)));
            }
          } finally {
            stopped=ticks();
            hostBusyPercent=busyPercent(before,hostTime());
            done = true;
            await importing;
            if(snapshotting)await snapshotting();
          }
          if(sharedProject){
            assert.equal(navigation.length,attempts*repetitions*readers.length);
            assert.ok([...navigation,...imports,...backups].every(v=>v.project===projects[0].index));
          }
          const stats = {
            hostBusyPercent,
            waves,writer:writerStats(imports,stopped),
            activity:{imports,backupWorkers:backups},
            overlaps:intersections(navigation,imports,backups),
            dataReady:quantiles(navigation.map(n=>n.data)),
            walBytes:Number(sql("select pg_wal_lsn_diff(pg_current_wal_insert_lsn(),'"+initial+"')")),
            pages: quantiles(page),
            paint: quantiles(paint),
            runs,
            errors: 0,
            bodyBytes: fullBrowser ? null : bytes / (page.length - paint.length),
            uploads: writes.length ? quantiles(writes) : null,
            requests:navigation.splice(0),
          };
          samples.push({ key, ...stats });
          record(key, stats);
          if(fullBrowser)checkWaves(stats,plan,key);
          if(traced && load==="idle" && !i)record(key+"-components",await replayComponents(screens,attempts));
        }
      const result = await capture;
      if (result instanceof Error) throw result;
      }finally{
        if(stopTelemetry)record(cold?"telemetryOff":"telemetryOn",await stopTelemetry());
      }
    }
    if(traced){
      record("clockEnd",await clockOffset(screen));
      const linkFile="private-links-"+randomUUID()+".json";
      writeFileSync(resolve(output,linkFile),JSON.stringify(privateLinks));
      record("localTraceLinks",linkFile);
    }
    // Separate these opens from the fixed baseline. Every dashboard has a different rotation.
    if(fullBrowser && profile!=="sentinels"){
      const cover=async(hot)=>{
        navigation.length=0;
        const rounds=hot?3:projects[0].boards.length;
        for(let i=0;i<rounds;i++){
          await Promise.all(projects.map((p,n)=>open(hot?projects[0]:p,hot?0:i,true,n)));
          await validateWave();
        }
        const data=quantiles(navigation.map(n=>n.data));
        const plots=quantiles(navigation.map(n=>n.plots));
        const unique=new Set(navigation.map(n=>n.project+"/"+n.board)).size;
        assert.equal(unique,hot?1:150);
        return {unique,data,plots};
      };
      const catalog=await cover(false);
      const shared=await cover(true);
      const filtered=[];
      for(const project of projects){
        const at=ticks();
        const value=await read(project.p+"/metrics/events_00/values?interval=day&filter.lane=lane0&from="+date(1006)+"&to="+date(1096));
        assert.deepEqual(value.points.map(p=>[p.date,p.value]),Array.from({length:90},(_,i)=>
          [date(i+1006),rows(project.index,0,(i+1006)*20,1)[0].count]));
        filtered.push(ticks()-at);
      }
      record("variety",{catalog,shared,filtered:quantiles(filtered),cacheEnabled:env.Database__CacheSeries==="true"});
    }
    record("final", {
      ledger: sql(ledger),
      storage: usage(),
      relations: size(),
    });
    assert.equal(sql(ledger),expectedLedger(1));
    assert.equal(sql(dailyLedger),expectedLedger(1));
    if(drill && profile!=="sentinels")await drill();
    }finally{
      clearInterval(monitor);
      while(sampling)await sleep(50);
      await sampleStorage();
      record("storageHighWater",peak);
    }
    if(profile||traced){
      const outcomes=samples.map(sample=>({key:sample.key,...checkWaves(sample,plan,sample.key)}));
      record("probeOutcomes",outcomes);
      assert.equal(outcomes.length,profile==="sentinels"?sentinels.length:scenarios.length*2);
      return;
    }
    for (const sample of samples) {
      const limit = sample.key.includes("ninety") ? 2000 : 5000;
      const load=sample.key.split("-").at(-1);
      const gate=assessment(load,limit,sample.dataReady.p95,sample.paint.p95,sample.errors,
        sample.overlaps,sample.requests.length);
      assert.equal(gate.outcome,"pass",sample.key+" "+JSON.stringify(gate));
      assert.ok(sample.pages.p95 <= limit, sample.key + " page p95");
      assert.ok(sample.paint.p95 <= limit, sample.key + " browser p95");
    }
  } finally {
    await browser.close();
  }
}
