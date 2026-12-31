import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
import {pacedWriter, writerStats} from "./capacity-controls.mjs";
import {checkTotal} from "./reference-values.mjs";
import {collectTelemetry} from "./capacity-telemetry.mjs";
import {assignment, comparisonCases, peakReaders, ranges, readings, scenarios, summarize} from "./usage-values.mjs";

async function setPeriods(api, projects) {
  for (const project of projects) {
    for (const {board, from, to} of Object.values(ranges)) {
      const target = project.boards[board];
      const current = await api(target.path + "/draft");
      assert.equal(current.revision, target.revision);
      const design = {...current.design, from, to};
      const saved = await api(target.path + "/draft", design, current.revision, "PUT");
      const published = await api(target.path + "/publish", {}, saved.revision);
      target.revision = published.revision;
      target.page = design.pages[0].id;
    }
  }
}

async function login(browser, origin, slot) {
  const page = await browser.newPage({viewport:{width:1440, height:960}, locale:"en-US"});
  page.setDefaultTimeout(120000);
  await page.goto(origin);
  await page.getByRole("link", {name:"Sign in"}).click();
  await page.getByRole("link", {name:"reader-" + slot, exact:true}).click();
  await page.getByRole("link", {name:"Group 0", exact:true}).waitFor();
  return page;
}

async function open(page, origin, project, target, wave, canonical) {
  const period = ranges[target.range];
  const board = project.boards[period.board];
  const path = canonical ? "/group"+project.index+"/overview-"+period.board :
    "/#"+project.id+"/overview/"+board.id;
  await page.goto(origin+path);
  await page.waitForFunction(() => performance.getEntriesByName("harbor-plots").length > 0);
  const timing = await page.evaluate(() => ({
    origin:performance.timeOrigin,
    documentEnd:Math.round(performance.getEntriesByType("navigation")[0].responseEnd),
    scriptEnd:Math.round(performance.getEntriesByType("resource")
      .find(r=>new URL(r.name).pathname==="/app.js")?.responseEnd??0),
    api:performance.getEntriesByType("resource").filter(r => new URL(r.name).pathname.startsWith("/api/v1/"))
      .map(r => ({
        route:new URL(r.name).pathname.endsWith("/dashboards/names") ? "names" :
          new URL(r.name).pathname.includes("/alerts/markers/") ? "markers" :
          /\/views(?:\/|$)/.test(new URL(r.name).pathname) ? "views" :
          new URL(r.name).pathname.includes("/dashboards/") ?
          (new URL(r.name).pathname.endsWith("/series") ? "series" : "publication") :
          (new URL(r.name).pathname.endsWith("/me") ? "me" :
            new URL(r.name).pathname.endsWith("/metrics") ? "metrics" : "projects"),
        start:Math.round(r.startTime), request:Math.round(r.requestStart),
        headers:Math.round(r.responseStart), end:Math.round(r.responseEnd),
        bytes:r.decodedBodySize,
        server:Object.fromEntries(r.serverTiming.filter(t => ["sql","app","db","pool","locks"].includes(t.name))
          .map(t => [t.name, Number(t.description || t.duration)]))
      })),
    data:Math.round(performance.getEntriesByName("harbor-data")[0].startTime),
    plots:Math.round(performance.getEntriesByName("harbor-plots")[0].startTime),
    series:performance.getEntriesByType("resource").filter(r => new URL(r.name).pathname.endsWith("/series"))
      .map(r => ({url:r.name, begin:Math.round(r.startTime), end:Math.round(r.responseEnd)}))
  }));
  assert.equal(timing.series.length, 1, "Expected one complete published page response");
  const [request] = timing.series;
  const url = new URL(request.url);
  assert.equal(url.pathname, "/api/v1" + board.path + "/pages/" + board.page + "/series");
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    from:period.from, to:period.to, publication:String(board.revision)
  });
  const start = timing.origin - performance.timeOrigin;
  return {...target, wave, start, end:start + timing.plots, data:timing.data, plots:timing.plots,
    documentEnd:timing.documentEnd, scriptEnd:timing.scriptEnd,
    seriesStart:request.begin, seriesEnd:request.end, api:timing.api};
}

// Keep DOM inspection and table expansion outside every timed group of opens.
async function validate(page, sample) {
  const {project, range} = sample;
  const view = await page.evaluate(() => {
    // Alert and annotation disclosures are independent of each chart's values table.
    const details = [...document.querySelectorAll(".widget-body > details:has(> .values)")];
    details.forEach(d => d.open = true);
    const labels = [...document.querySelectorAll(".widget-body > small.delivery")];
    return {plots:document.querySelectorAll(".plot svg").length, tables:details.length,
      versions:labels.map(s => s.innerText.match(/\bv(\d+)\b/)?.[1]),
      total:document.querySelector(".kpi")?.innerText};
  });
  assert.equal(view.plots, 7);
  assert.equal(view.tables, 7);
  assert.deepEqual(view.versions, Array(8).fill("1"));
  checkTotal(view.total, readings(project, range, 0)[0][1]);
  await page.waitForFunction(() => document.querySelectorAll(".widget-body .values table").length === 7);
  const tables = await page.locator(".widget-body .values table").evaluateAll(all => all.map(t => ({
    // The optional Explore column follows the reading. Validate its actual value column.
    unit:t.tHead.rows[0].cells[2].textContent,
    points:[...t.querySelectorAll("tbody tr")].map(r => [
      r.cells[0].textContent.trim(), Number(r.cells[2].textContent.trim().replaceAll(",", ""))
    ])
  })));
  assert.equal(tables.length, 7);
  for (const [index, table] of tables.entries()) {
    assert.equal(table.unit, "events");
    assert.deepEqual(table.points, readings(project, range, index + 1));
  }
}

async function runCase(context, pages, scenario, key, jobs, readyAt) {
  const {origin, projects, record, snapshot, ticks, sleep, upload, rows, delivery,
    quantiles, hostTime, busyPercent} = context;
  const active = pages.slice(0, scenario.users);
  const targets = active.map((_, slot) => assignment(scenario, slot));
  const warmup = [], samples = [], imports = [], backups = [], receipts = [];
  const clear = () => Promise.all(active.map(p => p.goto("about:blank")));
  async function wave(index) {
    const results = await Promise.allSettled(active.map(async (page, slot) => {
      const target = targets[slot];
      if (target.delay) await sleep(target.delay);
      return open(page, origin, projects[target.project], target, index, scenario.canonical);
    }));
    const failed = results.filter(r => r.status === "rejected");
    if (failed.length) {
      record(key + "-errors", {wave:index, failed:failed.length, completed:samples.length});
      throw failed[0].reason;
    }
    const batch = results.map(r => r.value);
    await Promise.all(active.map((page, slot) => validate(page, batch[slot])));
    (index >= 0 ? samples : warmup).push(...batch);
  }
  await clear();
  await wave(-1);
  await clear();
  let done = false;
  async function runWriter() {
    // Replace the same 20 observations on the last day of the displayed quarter.
    const lanes = 20;
    const finalDay = 89;
    await pacedWriter(ticks,sleep,()=>done,async (start,slot)=>{
      const p = projects[targets[imports.length % targets.length].project];
      const batch = delivery(rows(p.index, 1, finalDay * lanes, lanes));
      const result = await upload(p, 1, batch);
      assert.equal(result.updated, lanes);
      imports.push({start, end:ticks(), project:p.index,slot});
      receipts.push({p,batch,result});
    });
  }
  const combined = ["both", "sameProjectBoth"].includes(scenario.load);
  const benchmark = scenario.name.startsWith("burst-") && !process.argv.includes("--compare-viewer");
  const baseline = benchmark && context.pressure();
  const startWave = jobs && await jobs.arm(readyAt);
  const finish = combined || scenario.load === "backup" ? await snapshot(key, projects[0], backups) : null;
  if (startWave) await startWave();
  const before = hostTime();
  const writing = combined || scenario.load === "imports" ? runWriter().catch(e => e) : null;
  let stop, cpu;
  try {
    for (let index = 0; index < scenario.waves; index++) {
      if (index) await clear();
      await wave(index);
    }
  } finally {
    done = true;
    stop = ticks();
    cpu = busyPercent(before, hostTime());
    const error = await writing;
    if (finish) await finish();
    if (error) throw error;
  }
  const {peaks, metrics} = summarize(scenario, samples, imports, backups, quantiles);
  const pressure = benchmark ? context.pressure(baseline) : undefined;
  if(pressure){
    assert.equal(pressure.delta.batches,imports.length);
    assert.equal(pressure.after.queued+pressure.after.working,0);
  }
  if (jobs) {
    const evidence = await jobs.verify({samples,imports,backups});
    if (evidence.outcome !== "observed") process.exitCode = 1;
  }
  // Replaying is validation, never part of the measured workload.
  for(const {p,batch,result} of receipts)assert.deepEqual(await upload(p,1,batch),result);
  const writer=writerStats(imports, stop);
  if(writer)writer.latency=quantiles(imports.map(w=>w.end-w.start));
  record(key, {metrics, peaks, cpu, writer, pressure, replays:receipts.length, warmup, samples, imports, backups});
  return Object.values(metrics).map(m => m.outcome);
}

export async function runUsageMatrix(context) {
  const {api, projects, env, restart, record, origin} = context;
  await setPeriods(api, projects);
  const browser = await chromium.launch();
  const outcomes = [];
  try {
    const interference=process.argv.includes("--job-interference");
    const repeatPeak=process.argv.includes("--repeat-peak");
    const jobs=interference ? await (await import("./usage-jobs.mjs")).prepareJobs(context) : null;
    const workload=process.argv.includes("--workload-review");
    const compare = process.argv.indexOf("--compare-viewer");
    const sameUi = process.argv.includes("--same-ui");
    const reporting = sameUi ? await import("./reporting-probe.mjs") : null;
    const runs = workload || jobs ? [{name:"cached",cached:true}] :
      compare < 0 ? [{name:"cached", cached:true}, {name:"bypass", cached:false}] :
      (await import("./viewer-trials.mjs")).trials(process.env.HARBOR_DLL, process.argv.slice(compare + 1), sameUi);
    const sameProject=scenarios.find(s=>s.name==="burst-sameProjectBoth");
    const cases = repeatPeak ? scenarios.filter(s=>["normal","single","burst-idle"].includes(s.name)) :
      jobs ? [
      {...sameProject,name:"burst-control",canonical:true},
      {...sameProject,name:"burst-scheduled",canonical:true},
      ...scenarios.filter(s=>["normal","single","burst-idle"].includes(s.name)).map(s=>({...s,canonical:true}))
    ] : workload ? scenarios.filter(s=>s.name.startsWith("burst-")) :
      compare < 0 ? scenarios : comparisonCases(process.argv.includes("--mixed-only"), sameUi);
    record("usagePlan", {timeOrigin:performance.timeOrigin,browser:browser.version(), readers:peakReaders, ranges,
      scenarios:cases,workloadReview:workload,jobInterference:interference,repeatPeak});
    if (compare >= 0) record("viewerTrials", {sameUi, cases, runs:runs.map(({name, hash}) => ({name, hash}))});
    for (const run of runs) {
      env.Database__CacheSeries = String(run.cached);
      const pid = await restart(false, run.dll);
      if (run.verify) await run.verify(origin);
      if (reporting) await reporting.probe(context, pid, run.name);
      const readyAt=context.ticks();
      const counters=process.env.HARBOR_COUNTERS;
      const stopTelemetry=counters && compare<0 ? await collectTelemetry({
        pid,container:context.container,output:context.output,cold:!run.cached,counters
      }) : null;
      try {
        const pages = await Promise.all(Array.from({length:peakReaders}, (_, slot) => login(browser, origin, slot)));
        for (const scenario of cases) {
          const key = run.name + "-" + scenario.name;
          console.log("Starting", key);
          const scheduled=scenario.name==="burst-scheduled" ? jobs : null;
          outcomes.push(...await runCase(context, pages, scenario, key, scheduled, readyAt));
        }
        await Promise.all(pages.map(page => page.close()));
      } finally {
        if (stopTelemetry) record(run.name+"-telemetry",await stopTelemetry());
      }
    }
  } finally {
    await browser.close();
  }
  const counts = Object.fromEntries(["pass", "fail", "inconclusive"].map(value =>
    [value, outcomes.filter(outcome => outcome === value).length]));
  record("usageOutcomes", counts);
  // Retain every condition before signalling any latency or coverage failures to the caller.
  if (counts.fail || counts.inconclusive) process.exitCode = 1;
}
