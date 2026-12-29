import {execFileSync} from "node:child_process";
import {availableParallelism,cpus,freemem,platform,release,totalmem} from "node:os";
import {readFileSync,statfsSync} from "node:fs";
import {createHash} from "node:crypto";
import {setTimeout as delay} from "node:timers/promises";
import assert from "node:assert/strict";

export function remoteOrigins(env) {
  const {HARBOR_BROWSER_ENDPOINT:endpoint,HARBOR_BROWSER_ORIGIN:portal,HARBOR_BROWSER_ISSUER:issuer}=env;
  if (!endpoint) {
    assert.ok(!portal && !issuer,"Forwarded origins require an isolated browser endpoint");
    return {};
  }
  for (const origin of [portal,issuer]) {
    assert.match(origin??"",/^http:\/\/127\.0\.0\.1:[1-9]\d{3,4}$/,"Forward both loopback origins");
    assert.ok(Number(new URL(origin).port)>=1024);
  }
  assert.notEqual(portal,issuer);
  return {portal,issuer};
}

export function harnessIdentity() {
  const hash=createHash("sha256");
  const inputs=["build/*.mjs","tests/grouped.mjs","tests/chart-fixtures.mjs","tests/chart-frames.mjs",
    "src/Persistence/Operations/*.sql"];
  const files=execFileSync("git",["ls-files","--",...inputs],{encoding:"utf8"})
    .trim().split(/\r?\n/);
  for(const file of files)hash.update(file+"\0").update(readFileSync(file));
  return {commit:execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),
    sha256:hash.digest("hex"),dirty:!!execFileSync("git",["status","--short","--","build",...inputs],
      {encoding:"utf8"}).trim()};
}

function optional(read) {
  try {return read()??null;} catch {return null;}
}

function system(pid) {
  if (platform()==="win32") {
    const script = `
      $app=Get-Process -Id ${pid}
      $module=$app.Modules | Where-Object ModuleName -eq coreclr.dll | Select-Object -First 1
      $cpu=Get-CimInstance Win32_Processor | Select-Object -First 1
      $battery=Get-CimInstance Win32_Battery | Select-Object -First 1
      $disk=Get-Partition -DriveLetter (Get-Location).Drive.Name -ErrorAction SilentlyContinue | Get-Disk
      $medium=Get-PhysicalDisk -ErrorAction SilentlyContinue | Where-Object DeviceId -eq $disk.Number | Select-Object -First 1
      @{clr=$module.FileVersionInfo.ProductVersion; affinity=$app.ProcessorAffinity.ToInt64()
        currentMHz=$cpu.CurrentClockSpeed; maxMHz=$cpu.MaxClockSpeed; batteryStatus=$battery.BatteryStatus
        storage=if($medium){$medium.MediaType.ToString()}; powerPlan=(powercfg /GETACTIVESCHEME | Select-String -Pattern '[a-fA-F0-9-]{36}').Matches.Value
      } | ConvertTo-Json -Compress`;
    return optional(()=>JSON.parse(execFileSync("powershell.exe",["-NoProfile","-NonInteractive","-Command",script],
      {windowsHide:true,encoding:"utf8",timeout:20000,stdio:["ignore","pipe","pipe"]})));
  }
  const maps=optional(()=>readFileSync("/proc/"+pid+"/maps","utf8"));
  return {clr:maps?.match(/\/Microsoft.NETCore.App\/([^/]+)\/libcoreclr.so/)?.[1]??null,
    affinity:optional(()=>readFileSync("/proc/"+pid+"/status","utf8").match(/Cpus_allowed_list:\s*(.+)/)?.[1]),
    currentMHz:cpus()[0]?.speed??null,storage:null,powerPlan:null};
}

function cpuTotals() {
  const values=cpus().map(c=>c.times);
  return {idle:values.reduce((s,v)=>s+v.idle,0),
    all:values.reduce((s,v)=>s+v.user+v.nice+v.sys+v.irq+v.idle,0)};
}

export async function liveHost({pid,sql,docker,container,env,output}) {
  const machine=system(pid);
  const fs=statfsSync(output);
  const settings=JSON.parse(sql(`select json_object_agg(name,setting||coalesce(unit,'')) from pg_settings
    where name in ('shared_buffers','work_mem','max_connections','effective_cache_size','max_worker_processes')`));
  const guest=optional(()=>docker("exec",container,"sh","-c",
    "cat /sys/fs/cgroup/cpu.max /sys/fs/cgroup/memory.max; nproc; grep MemTotal /proc/meminfo"));
  const volume=docker("exec",container,"stat","-f","-c","%T","/var/lib/postgresql/data");
  const first=cpuTotals();
  await delay(1000);
  const last=cpuTotals();
  return {machine,os:platform()+" "+release(),node:process.version,sdk:execFileSync("dotnet",["--version"],{encoding:"utf8"}).trim(),
    processorCount:env.DOTNET_PROCESSOR_COUNT??null,heapLimit:env.DOTNET_GCHeapHardLimit??null,
    logical:cpus().length,parallelism:availableParallelism(),cpu:cpus()[0]?.model??null,
    memoryBytes:totalmem(),availableBytes:freemem(),freeDiskBytes:fs.bavail*fs.bsize,
    idleSampleBusyPercent:last.all>first.all?Math.round(1000*(1-(last.idle-first.idle)/(last.all-first.all)))/10:null,
    postgres:sql("show server_version"),settings,guest,volume,
    postgresImage:docker("inspect","--format","{{.Image}}",container)};
}
