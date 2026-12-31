import {spawn} from "node:child_process";
import {createInterface} from "node:readline";
import {once} from "node:events";
import {cpus,freemem} from "node:os";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {randomUUID} from "node:crypto";

// A persistent connection avoids a docker exec and psql startup for every sample.
// Never extract query text, relation names, credentials or application identities.
const probe = `select json_build_object(
  'sessions',count(*),'running',count(*) filter(where state='active'),
  'lockWait',count(*) filter(where wait_event_type='Lock'),
  'ioWait',count(*) filter(where wait_event_type='IO'),
  'blocked',count(*) filter(where cardinality(pg_blocking_pids(pid))>0),
  'wal',(select wal_bytes from pg_stat_wal),
  'checkpoints',(select num_timed+num_requested from pg_stat_checkpointer),
  'readMs',(select blk_read_time from pg_stat_database where datname=current_database()),
  'writeMs',(select blk_write_time from pg_stat_database where datname=current_database()),
  'calls',(select sum(calls) from pg_stat_statements),
  'statementMs',(select sum(total_exec_time) from pg_stat_statements))
from pg_stat_activity where datname=current_database() and pid<>pg_backend_pid();`;

const windows = `
$ErrorActionPreference="SilentlyContinue"
$counters=@{}
$counters.queue=New-Object Diagnostics.PerformanceCounter("System","Processor Queue Length")
$counters.diskSec=New-Object Diagnostics.PerformanceCounter("PhysicalDisk","Avg. Disk sec/Transfer","_Total")
$counters.diskQueue=New-Object Diagnostics.PerformanceCounter("PhysicalDisk","Current Disk Queue Length","_Total")
while($true){
  $row=@{}
  foreach($item in $counters.GetEnumerator()){
    try{$row[$item.Key]=$item.Value.NextValue()}catch{$row[$item.Key]=$null}
  }
  $browser=Get-Process -Name chrome-headless-shell,headless_shell
  $guest=Get-Process -Name vmmemWSL,vmmem
  $row.browserCpuSeconds=if($browser){($browser | Measure-Object CPU -Sum).Sum}
  $row.dockerCpuSeconds=if($guest){($guest | Measure-Object CPU -Sum).Sum}
  $row | ConvertTo-Json -Compress
  Start-Sleep -Milliseconds 1000
}`;

const frequency = `
$ErrorActionPreference="SilentlyContinue"
while($true){
  $cpu=Get-CimInstance -OperationTimeoutSec 3 -ClassName Win32_PerfFormattedData_Counters_ProcessorInformation -Filter "Name='_Total'"
  @{mhz=$cpu.ProcessorFrequency;effectivePercent=$cpu.PercentProcessorPerformance} | ConvertTo-Json -Compress
  Start-Sleep -Milliseconds 1000
}`;

function cpu() {
  const values=cpus().map(c=>c.times);
  return {idle:values.reduce((s,v)=>s+v.idle,0),
    all:values.reduce((s,v)=>s+v.user+v.nice+v.sys+v.irq+v.idle,0)};
}

export function parseCounters(input,origin) {
  const samples=[];
  for(const line of input.split(/\r?\n/).slice(1)){
    const [stamp,provider,name,,value]=line.split(",");
    if(!value || !Number.isFinite(Number(value)))continue;
    if(!["System.Runtime","MetricHarbor","Npgsql","Microsoft.AspNetCore.Hosting"].includes(provider))continue;
    const metric=name.split(/[ \[]/)[0];
    const work=provider==="MetricHarbor" && /^harbor\.work\.(pool|transaction|project|lag|render)$/.test(metric);
    const workload=work && name.match(/(?:\[|;)workload=(general|report|review|alert)(?=;|\])/)?.[1];
    if(!workload && !/^(dotnet\.(process|gc|thread_pool)|harbor\.(locks|database|pool)|http\.server|db\.client)\.[a-z._]+$/.test(metric) &&
      !["harbor.locks","harbor.database","harbor.pool","harbor.request"].includes(metric))continue;
    const percentile=name.match(/Percentile=(\d+)/)?.[1];
    if(percentile && percentile!=="95")continue;
    // Keep only bounded labels. In particular, pool tags may contain connection strings.
    const tag=name.match(/(?:cpu.mode|db.client.connection.state|gc.heap.generation)=([a-z0-9]+)/)?.[1];
    const template=name.match(/(?:^|[;\[])(?:http\.)?route=([^;\]]+)/)?.[1]?.replace(/\/$/,"");
    const route=["series","metrics","me","projects","version"].find(k=>template?.endsWith("/"+k))
      ??(template?.match(/\/dashboards\/\{[^}]+\}$/)?"publication":undefined);
    const time=Date.parse(stamp);
    samples.push({at:Number.isFinite(time)?Math.round(time-origin):null,metric,
      ...(workload?{workload}:{}),...(tag?{tag}:{}),...(route?{route}:{}),...(percentile?{p95:true}:{}),value:Number(value)});
  }
  return samples;
}

export async function collectTelemetry({container,pid,output,cold,counters}) {
  const children=[],errors=[],rows=[],host=[];
  const now=()=>Math.round(performance.now());
  let last=cpu(),previous=now();
  const tick=setInterval(()=>{
    const current=cpu(),at=now(),total=current.all-last.all;
    host.push({at,lag:Math.max(0,at-previous-1000),free:freemem(),
      busy:total>0?Math.round(1000*(1-(current.idle-last.idle)/total))/10:null});
    last=current;
    previous=at;
  },1000);
  function child(name,cmd,args) {
    const proc=spawn(cmd,args,{windowsHide:true,stdio:["pipe","pipe","pipe"]});
    children.push(proc);
    proc.on("error",()=>errors.push(name+" launch failed"));
    proc.stdin.on("error",()=>{});
    proc.stderr.on("data",()=>{if(!errors.includes(name+" stderr"))errors.push(name+" stderr");});
    if(name==="counters")proc.stdout.resume();
    else createInterface({input:proc.stdout}).on("line",line=>{
      if(!line.startsWith("{"))return;
      try{rows.push({source:name,at:now(),values:JSON.parse(line)});}
      catch{errors.push(name+" invalid sample");}
    });
    return proc;
  }
  const postgres=child("postgres","docker",["exec","-i",container,"psql","-XqAt","-U","postgres",
    "-v","ON_ERROR_STOP=1"]);
  postgres.stdin.write(probe+"\n");
  const sample=setInterval(()=>postgres.stdin.write(probe+"\n"),1000);
  if(process.platform==="win32")for(const [name,script] of [["windows",windows],["frequency",frequency]])
    child(name,"powershell.exe",["-NoProfile","-NonInteractive","-Command",script]);
  const path=join(output,(cold?"uncached":"warm")+"-"+randomUUID()+".csv");
  if(counters)child("counters",counters,["collect","--process-id",String(pid),"--format","csv",
    "--output",path,"--refresh-interval","1","--maxHistograms","200","--counters",
    "MetricHarbor,System.Runtime,Microsoft.AspNetCore.Hosting,Npgsql"]);
  return async()=>{
    clearInterval(tick);
    clearInterval(sample);
    postgres.stdin.end();
    await Promise.all(children.map(async proc=>{
      if(proc.exitCode!==null || !proc.pid)return;
      const end=once(proc,"exit").catch(()=>{});
      if(proc===postgres || proc.spawnfile===counters) {
        if(proc!==postgres)proc.stdin.end("q\n");
        const stop=setTimeout(()=>proc.kill(),1500);
        await end;
        clearTimeout(stop);
      }else{proc.kill();await end;}
    }));
    let runtime=[];
    if(counters){
      try{runtime=parseCounters(readFileSync(path,"utf8"),performance.timeOrigin);}
      catch{errors.push("Counters unavailable");}
    }
    return {host,rows,runtime,errors};
  };
}
