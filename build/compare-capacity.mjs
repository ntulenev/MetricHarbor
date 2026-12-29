import {execFileSync} from "node:child_process";
import {cpSync,copyFileSync,mkdtempSync,readFileSync,writeFileSync} from "node:fs";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import assert from "node:assert/strict";
import {publishManifest} from "./publish-manifest.mjs";
import {traceSummary} from "./trace-summary.mjs";
import {evidenceIdentity} from "./capacity-controls.mjs";

export function blocks() {
  // Reverse the order for the second block. Both orders and tracing states
  // occur for each version, and neighbours within each pair share a schedule.
  return [[4,5,5,4],[5,4,4,5]].flatMap((order,index)=>order.map((rc,i)=>({
    rc,seed:"paired-"+(index?"b":"a"),trace:i<2
  })));
}

const read=file=>JSON.parse(readFileSync(file,"utf8"));
const home="src/Host.Tests/bin/TestRuns";
const seed=rc=>join(home,"capacity-1.1-rc"+rc,"report.json");

function source(rc,path){
  const report=read(seed(rc));
  const root=resolve(path);
  const manifest=publishManifest(root);
  const executable=manifest.files.find(f=>f.path==="MetricHarbor.dll");
  evidenceIdentity({manifest,sha256:executable.sha256},report.seedBuild??report.build,
    report.environment.tag,"v2.3.0-rc."+rc);
  return {root,manifest};
}

export function checkedAssets(destination,selected){
  // A new staging copy is the only mutable tree. The published originals stay
  // untouched. Keep the host's designer module for its startup digest check.
  cpSync(join(selected.root,"wwwroot"),join(destination,"wwwroot"),{recursive:true});
  const staged=publishManifest(destination);
  for(const f of selected.manifest.files.filter(f=>f.path.startsWith("wwwroot/")))
    assert.equal(staged.files.find(s=>s.path===f.path)?.sha256,f.sha256,"Web manifest mismatch");
  return staged.sha256;
}

function run(kind,a,b){
  assert.ok(["--assets","--paired","--order"].includes(kind) && a && b,
    "Supply --assets, --paired or --order followed by RC.4 and RC.5 publish directories");
  const sources={4:source(4,a),5:source(5,b)};
  const output=mkdtempSync(join(home,"comparison-"));
  console.log("Diagnostic results",output);
  const env={...process.env,HARBOR_DISTINCT:"0",HARBOR_BROWSER_WAVE:"1",HARBOR_BACKUP_WAVE:"1",
    HARBOR_SHARED_WAVE:"1",HARBOR_ROUNDS:"3",HARBOR_REPEATS:"1",HARBOR_FIRST_TOUCH:"1"};
  const exec=(args,options)=>execFileSync(process.execPath,args,{env:{...env,...options},
    stdio:"inherit",windowsHide:true});
  if(kind==="--assets"){
    const staged={};
    for(const rc of [4,5]){
      const root=join(output,"assets-"+rc);
      cpSync(sources[5].root,root,{recursive:true});
      const hash=checkedAssets(root,sources[rc]);
      staged[rc]={root,hash};
    }
    let trial=0;
    for(const readers of [10,1])for(const rc of [4,5,5,4]){
      const {root,hash}=staged[rc];
      const input=join(home,"grouped-diagnostic","timings-"+readers+".json");
      let missed=false;
      try{
        exec(["tests/grouped.mjs","--profile-reads"],{HARBOR_DLL:join(root,"MetricHarbor.dll"),
          HARBOR_ASSET_COMPARISON:hash,HARBOR_TRACE:"1",HARBOR_GROUP_ROUNDS:"3",HARBOR_GROUP_READERS:String(readers)});
      }catch(error){
        // Only a published, complete grouped result can document a latency miss.
        if(error.status!==2)throw error;
        const report=read(input);
        if(!report.verified || !report.summary.overBudget ||
          Math.max(report.summary.dataP95,report.summary.plotsP95)<=2000) throw error;
        missed=true;
      }
      const result=read(input);
      assert.ok(result.verified && result.assetHash===hash && result.summary.count===readers*3);
      assert.equal(publishManifest(root).sha256,hash);
      copyFileSync(join(home,"grouped-diagnostic","private-links.json"),join(output,"private-links-"+(trial+1)+".json"));
      writeFileSync(join(output,"assets-"+(++trial)+".json"),
        JSON.stringify({assets:rc,readers,hash,missed,...result}));
    }
    return;
  }
  const trials=kind==="--order"?["baseline","extended"].map(profile=>({
    rc:5,seed:"paired-a",trace:false,profile})):blocks();
  for(const [i,{rc,seed:order,trace,profile="sentinels"}] of trials.entries()){
    const settings={HARBOR_DLL:join(sources[rc].root,"MetricHarbor.dll"),
      HARBOR_CAPACITY_LABEL:"rc"+rc,HARBOR_SCHEDULE_SEED:order,HARBOR_PROBE:profile,
      HARBOR_SHARED_WAVE:profile==="baseline"?"0":"1",HARBOR_TRACE:trace?"1":"0"};
    // Keep the 30-second reference collector out of the uninstrumented control.
    if(!trace)settings.HARBOR_COUNTERS="";
    console.log("Trial",i+1,rc,order,trace,profile);
    exec(["build/capacity.mjs","--reuse"],settings);
    const raw=read(seed(rc)),summary=traceSummary(raw);
    assert.equal(summary.manifest,publishManifest(sources[rc].root).sha256);
    copyFileSync(seed(rc),join(output,"private-"+(i+1)+".json"));
    if(trace){
      assert.match(raw.localTraceLinks,/^private-links-[0-9a-f-]{36}\.json$/);
      copyFileSync(join(home,"capacity-1.1-rc"+rc,raw.localTraceLinks),join(output,"private-links-"+(i+1)+".json"));
    }
    writeFileSync(join(output,"trial-"+(i+1)+".json"),JSON.stringify(summary,null,2));
  }
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  run(...process.argv.slice(2));
