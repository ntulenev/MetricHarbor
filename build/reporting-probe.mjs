// Diagnostic for the disposable comparison host only. No account names, query
// text, local paths, tokens or per-request identifiers enter the report.
import assert from "node:assert/strict";
import {execFileSync, spawn} from "node:child_process";
import {randomUUID} from "node:crypto";
import {once} from "node:events";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {parseCounters} from "./capacity-telemetry.mjs";
import {peakReaders} from "./usage-values.mjs";

function resources(pid, container) {
  const hint = process.env.HARBOR_TRIAL_CPUS;
  if (!hint) return null;
  assert.match(hint, /^[1-9]$|^1[0-6]$/);
  assert.match(container, /^[0-9a-f]{64}$/);
  assert.ok(Number.isInteger(pid) && pid > 0);
  assert.equal(process.env.DOTNET_PROCESSOR_COUNT, hint);
  const options = {windowsHide:true, encoding:"utf8"};
  // Only constrain the just-launched test child and the disposable database.
  if (process.platform === "win32") {
    const script = "$app=Get-Process -Id " + pid + "; $app.ProcessorAffinity=" + (2 ** Number(hint) - 1) +
      "; $app.Refresh(); $app.ProcessorAffinity.ToInt64()";
    const mask = execFileSync("pwsh", ["-NoProfile", "-NonInteractive", "-Command", script], options);
    assert.equal(Number(mask.trim()), 2 ** Number(hint) - 1);
  } else {
    execFileSync("taskset", ["-apc", "0-" + (Number(hint) - 1), String(pid)], options);
  }
  execFileSync("docker", ["update", "--cpus", hint, container], options);
  return {applicationProcessors:Number(hint), databaseCpuLimit:Number(hint)};
}

export function aggregateCounters(samples) {
  const values = metric => samples.filter(s => s.metric === metric).map(s => s.value);
  const rates = values("dotnet.gc.heap.total_allocated");
  const queue = values("dotnet.thread_pool.queue.length");
  return {intervals:rates.length, allocatedBytes:rates.length ? rates.reduce((a,b) => a+b, 0) : null,
    peakThreadQueue:queue.length ? Math.max(...queue) : null};
}

async function counters(pid, output) {
  const tool = process.env.HARBOR_COUNTERS;
  if (!tool) return async () => null;
  const path = join(output, "reporting-" + randomUUID() + ".csv");
  const child = spawn(tool, ["collect", "--process-id", String(pid), "--format", "csv",
    "--output", path, "--refresh-interval", "1", "--counters", "System.Runtime"],
    {windowsHide:true, stdio:["pipe","ignore","ignore"]});
  const done = once(child, "exit").catch(() => null);
  child.stdin.on("error", () => {});
  await delay(3500);
  return async () => {
    await delay(1800);
    child.stdin.end("q\n");
    const timeout = setTimeout(() => child.kill(), 5000);
    await done;
    clearTimeout(timeout);
    const samples = parseCounters(readFileSync(path, "utf8"), performance.timeOrigin);
    return aggregateCounters(samples);
  };
}

export async function probe({origin, projects, token, sql, record, quantiles, output, container}, pid, name) {
  const limits = resources(pid, container);
  const clients = await Promise.all(Array.from({length:peakReaders}, async (_, slot) => {
    const key = await token("reader-" + slot);
    const board = projects[slot % projects.length].boards[slot === peakReaders - 1 ? 1 : 0];
    return async () => {
      const start = performance.now();
      const response = await fetch(origin + "/api/v1" + board.path, {
        headers:{authorization:"Bearer " + key}
      });
      assert.equal(response.status, 200);
      const value = await response.json();
      const elapsed = performance.now() - start;
      assert.equal(value.id, board.id);
      assert.equal(value.revision, board.revision);
      const timing = response.headers.get("server-timing");
      const commands = Number(timing.match(/sql;desc="(\d+)"/)?.[1]);
      assert.ok(commands > 0);
      return {elapsed, commands};
    };
  }));
  const wave = () => Promise.all(clients.map(read => read()));
  for (let n = 0; n < 3; n++) await wave();
  sql("select pg_stat_statements_reset()");
  const stop = await counters(pid, output);
  const samples = [];
  let runtime;
  try {
    for (let n = 0; n < 40; n++) samples.push(...await wave());
  } finally {
    runtime = await stop();
  }
  const counts = new Set(samples.map(s => s.commands));
  assert.equal(counts.size, 1);
  // Restrict statement totals to the scoped identity, project and membership reads.
  const access = JSON.parse(sql("select json_build_object(" +
    "'calls',sum(calls),'rows',sum(rows),'executionMs',sum(total_exec_time)," +
    "'hits',sum(shared_blks_hit),'reads',sum(shared_blks_read),'tempWrites',sum(temp_blks_written)) " +
    "from pg_stat_statements where query ilike 'select %' and " +
    "(query ilike '%from users where issuer=%' or query ilike '%from users u %' " +
    "or query ilike '%from projects where project_id=%' or query ilike '%from memberships where project_id=%')"));
  assert.ok(access.calls >= samples.length, "Missing reporting SQL samples");
  record(name + "-probe", {limits, commands:samples[0].commands, runtime, access,
    elapsed:quantiles(samples.map(s => s.elapsed))});
}
