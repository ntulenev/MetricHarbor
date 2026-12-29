// Operator process. Use a separate storage mount and an independently managed key.
import {spawn} from "node:child_process";
import {once} from "node:events";
import {createInterface} from "node:readline";
import {readFileSync} from "node:fs";
import {stat,rename,unlink,copyFile,constants} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,isAbsolute} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import assert from "node:assert/strict";
import {seal,unseal} from "./package.mjs";
import {versionTag} from "../tests/version.mjs";

const sql=name=>readFileSync(new URL("../src/Persistence/Operations/"+name+".sql",import.meta.url),"utf8").trimEnd()+"\n";
const key=Buffer.from(process.env.HARBOR_BACKUP_KEY||"","base64");
const dir=process.env.HARBOR_BACKUP_DIR||"";
const quota=Number(process.env.HARBOR_BACKUP_BYTES||8*1024**3);
const container=process.env.HARBOR_TEST_CONTAINER;
assert.ok(!container||/^[a-f0-9]{64}$/.test(container));
assert.ok(key.length===32 && isAbsolute(dir)&&Number.isSafeInteger(quota)&&quota>0,
  "Set a 32-byte base64 key, absolute backup directory and positive byte limit.");
const archive=id=>{
  assert.match(id,/^[a-f0-9-]{36}$/);
  return join(dir,id+".mhb");
};

function connect(vars={},measurement){
  const flags=["-X","-qAt","-v","ON_ERROR_STOP=1",
    ...Object.entries(vars).flatMap(([k,v])=>["-v",k+"="+v])];
  const child=spawn(container?"docker":"psql",container?
    ["exec","-i",container,"psql","-U","postgres",...flags]:flags,
    {stdio:["pipe","pipe","pipe"],windowsHide:true});
  if(measurement){
    // Discard all other psql diagnostics. They can contain source data.
    createInterface({input:child.stderr}).on("line",line=>{
      const timing=/^capture-timing (\d+(?:\.\d+)?) (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)$/.exec(line);
      if(!timing)return;
      const [metadataMs,rowsEnd,snapshotMs]=timing.slice(1).map(Number);
      Object.assign(measurement,{metadataMs,rowsMs:rowsEnd-metadataMs,
        checksMs:snapshotMs-rowsEnd,snapshotMs});
    });
  }else if(container&&process.env.HARBOR_TEST_DIAGNOSTICS==="1")child.stderr.pipe(process.stderr);
  else child.stderr.resume(); // PostgreSQL diagnostics can contain row data.
  child.stdin.on("error",()=>{});
  const exit=once(child,"close").then(([code])=>code,()=>-1);
  return {child,async done(){assert.equal(await exit,0,"Database operation refused")}};
}
async function run(input,vars={}){
  const {child,done}=connect(vars);
  child.stdin.end(input);
  let result="";
  for await(const part of child.stdout) result+=part;
  await done();
  return result.trim();
}
const guard=sql("check-job");
async function processOne(){
  const raw=await run(sql("claim"));
  if(!raw)return false;
  const j=JSON.parse(raw);
  const vars={job:j.id,lease:j.lease,release:versionTag};
  let next=0;
  async function tick(){
    if(Date.now()<next)return;
    assert.equal(await run(guard+sql("progress"),vars),j.id);
    next=Date.now()+5000;
  }
  const done=async report=>run(guard+sql("complete"),{...vars,
    report:Buffer.from(JSON.stringify(report)).toString("base64")});
  const heartbeat=setInterval(()=>tick().catch(()=>{}),60000);
  try {
    await tick();
    assert.ok((await stat(dir)).isDirectory());
    if(j.operation==="backup"||j.operation==="configuration"){
      const file=archive(j.id),temp=file+"."+j.lease+".part";
      const spool=join(process.env.HARBOR_BACKUP_SPOOL||tmpdir(),"harbor-"+j.lease+".part");
      const measurement=container&&process.argv.includes("--measure")?{}:null;
      const cpu=measurement && process.cpuUsage();
      const {child,done:finish}=connect(measurement?{...vars,measure_capture:1}:vars,measurement);
      const captureStarted=performance.timeOrigin+performance.now();
      child.stdin.end(guard+sql("capture"));
      try{
        const report=await seal(child.stdout,spool,j.id,key,quota,tick,measurement);
        await finish();
        const sealed=performance.now();
        next=0;await tick();
        const placing=performance.now();
        await copyFile(spool,temp,constants.COPYFILE_EXCL);
        next=0;await tick();
        await rename(temp,file);
        const captureEnded=performance.timeOrigin+performance.now();
        await done(report);
        if(measurement){
          const used=process.cpuUsage(cpu);
          console.log(JSON.stringify({captureStarted,captureEnded,...measurement,
            streamMs:performance.timeOrigin+sealed-captureStarted,
            placementMs:captureEnded-performance.timeOrigin-placing,
            completionMs:performance.timeOrigin+performance.now()-captureEnded,
            cpuMs:(used.user+used.system)/1000,peakRssKiB:process.resourceUsage().maxRSS}));
        }
      }finally{
        if(child.exitCode===null)child.kill();
        await unlink(spool).catch(()=>{});
        await unlink(temp).catch(()=>{});
      }
    }else if(j.operation==="expire"){
      const id=j.options.source;
      const replacement=await run(guard+"select replacement_point(j) from project_jobs j where id=((pg_temp.job()).options->>'source')::uuid;",vars);
      const alternate=replacement?await unseal(archive(replacement),replacement,key,quota,tick):null;
      assert.equal(await run(guard+sql("reserve-expiry"),{...vars,replacement,checksum:alternate?.sha256||""}),id);
      const sourceFile=archive(id);
      // Persist evidence of a real file before unlink. An initially missing package must fail.
      if(!j.options.removalSeen){
        assert.ok((await stat(sourceFile)).isFile());
        assert.equal(await run(guard+sql("confirm-source"),vars),j.id);
      }
      let reconciled=false;
      try{await unlink(sourceFile);}
      catch(error){
        if(error.code!=="ENOENT"||!j.options.removalSeen)throw error;
        assert.ok((await stat(dir)).isDirectory());
        reconciled=true;
      }
      await done({source:id,reconciled});
    }else{
      const id=j.options.source;
      const manifest=await unseal(archive(id),id,key,quota,async()=>tick());
      // Source binding is verified against the project or registered provenance in restore.sql.
      assert.ok(manifest.schema>=11);
      const {child,done:finish}=connect(vars);
      const send=async chunk=>{
        if(child.stdin.destroyed)throw Error("Staging stopped");
        if(!child.stdin.write(chunk))await once(child.stdin,"drain");
      };
      try {
        await send(guard+sql("stage"));
        const checked=await unseal(archive(id),id,key,quota,async chunk=>{await tick();await send(chunk);});
        assert.deepEqual(checked,manifest);
        child.stdin.end("\\.\n"+sql("restore")+(j.operation==="verify"?"rollback;\n":sql("promote")));
        await finish();
        if(j.operation==="verify")await done(manifest);
      }finally{if(child.exitCode===null)child.kill();}
    }
    console.log("Finished",j.operation,j.id);
  }catch(err){
    if(container&&process.env.HARBOR_TEST_DIAGNOSTICS==="1")console.error(err.message);
    await run(sql("failed"),vars);
    console.error("Job failed or was cancelled",j.id);
    if(process.argv.includes("--once"))process.exitCode=1;
  }
  finally{clearInterval(heartbeat);}
  return true;
}
async function transfer(mode,id,project,account,destination){
  assert.match(project,/^[a-f0-9-]{36}$/);
  assert.match(account,/^[a-f0-9-]{36}$/);
  const manifest=await unseal(archive(id),id,key,quota,async()=>{});
  const record=outcome=>run(sql("transfer"),{outcome,project,account,job:id,full:String(manifest.full),source:manifest.source,
    incoming:String(mode==="--register"),checksum:manifest.sha256,
    report:Buffer.from(JSON.stringify(manifest)).toString("base64")});
  if(mode==="--download"){
    assert.ok(isAbsolute(destination));
    await record("requested");
    try{ await copyFile(archive(id),destination,constants.COPYFILE_EXCL); }
    catch(error){await record("failed");throw error;}
  }
  await record("ok");
  console.log("Recorded package transfer",id);
}
if(["--register","--download"].includes(process.argv[2]))await transfer(...process.argv.slice(2));
else if(process.argv.includes("--once"))await processOne();
else for(;;){
  if(!await processOne())await delay(5000);
}
