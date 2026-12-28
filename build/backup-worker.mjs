// Operator process. Use a separate storage mount and an independently managed key.
import {spawn} from "node:child_process";
import {once} from "node:events";
import {readFileSync} from "node:fs";
import {stat,rename,unlink} from "node:fs/promises";
import {join,isAbsolute} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import assert from "node:assert/strict";
import {seal,unseal} from "./package.mjs";
import {versionTag} from "../tests/version.mjs";

const sql=name=>readFileSync(new URL("../src/Persistence/Operations/"+name+".sql",import.meta.url),"utf8")+"\n";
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

function connect(vars={}){
  const flags=["-X","-qAt","-v","ON_ERROR_STOP=1",
    ...Object.entries(vars).flatMap(([k,v])=>["-v",k+"="+v])];
  const child=spawn(container?"docker":"psql",container?
    ["exec","-i",container,"psql","-U","postgres",...flags]:flags,
    {stdio:["pipe","pipe","pipe"],windowsHide:true});
  if(container&&process.env.HARBOR_TEST_DIAGNOSTICS==="1")child.stderr.pipe(process.stderr);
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
  try {
    await tick();
    assert.ok((await stat(dir)).isDirectory());
    if(j.operation==="backup"||j.operation==="configuration"){
      const file=archive(j.id),temp=file+"."+j.lease+".part";
      const {child,done:finish}=connect(vars);
      child.stdin.end(guard+sql("capture"));
      try{
        const report=await seal(child.stdout,temp,j.id,key,quota,tick);
        await finish();
        next=0;await tick();
        await rename(temp,file);
        await done(report);
      }finally{
        if(child.exitCode===null)child.kill();
        await unlink(temp).catch(()=>{});
      }
    }else if(j.operation==="expire"){
      await done({source:j.options.source});
      await unlink(archive(j.options.source));
    }else{
      const id=j.options.source;
      const manifest=await unseal(archive(id),id,key,quota,async()=>tick());
      assert.equal(manifest.source,j.project_id);
      if(j.operation==="verify")await done(manifest);
      else throw Error("Unsupported operation");
    }
    console.log("Finished",j.operation,j.id);
  }catch{
    await run(sql("failed"),vars);
    console.error("Job failed or was cancelled",j.id);
    if(process.argv.includes("--once"))process.exitCode=1;
  }
  return true;
}
if(process.argv.includes("--once"))await processOne();
else for(;;){
  if(!await processOne())await delay(5000);
}
