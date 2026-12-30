// Exercise a real predecessor binary, the migrated database and a restored predecessor in isolation.
import {isolated} from "../build/isolated.mjs";
import {execFileSync,spawn} from "node:child_process";
import {randomUUID} from "node:crypto";
import {once} from "node:events";
import {mkdirSync,readFileSync,rmSync} from "node:fs";
import {resolve,join} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import assert from "node:assert/strict";

const predecessor=process.argv[2]??"v2.2.0";
const schema=new Map([["v2.0.0",14],["v2.1.0",17],["v2.2.0",19],["v2.3.0-rc.6",20],["v2.4.0-rc.1",20],["v2.5.0-rc.1",20],["v2.6.0-rc.1",20],["v2.7.0-rc.1",23],["v2.8.0-rc.1",24],["v2.9.0-rc.1",24],["v2.10.0-rc.1",24]]).get(predecessor);
assert.ok(schema,"Choose a supported predecessor tag");
const root=resolve("src/Host.Tests/bin/TestRuns/previous-"+randomUUID());
mkdirSync(root,{recursive:true});
const run=(tool,args,opts={})=>execFileSync(tool,args,{windowsHide:true,...opts});
const previous=join(root,"published","MetricHarbor.dll");
const project="570e0000-0000-4000-8000-000000000002";
const start=performance.now();
async function open(env,callback){
  const child=spawn("dotnet",[previous],{env,cwd:join(root,"published"),windowsHide:true,stdio:"inherit"});
  try{
    for(let i=0;i<150&&child.exitCode===null;i++){
      if(await fetch(env.ASPNETCORE_URLS+"/health/ready").then(r=>r.ok,()=>false))return await callback();
      await delay(200);
    }
    throw Error("Predecessor failed readiness");
  }finally{
    if(child.exitCode===null){child.kill();await once(child,"exit");}
  }
}
async function request(env,path,body){
  const token=await fetch(env.Identity__Issuer+"/fixture?sub=owner&resource=api",{method:"POST"});
  const authorization="Bearer "+(await token.json()).access_token;
  const response=await fetch(env.ASPNETCORE_URLS+"/api/v1/projects/"+project+path,{
    headers:{authorization,"content-type":"application/json",connection:"close"},
    body:JSON.stringify(body),method:body?"POST":"GET"
  });
  assert.equal(response.status,200,path);
  return response.json();
}
async function verify(env){
  const [board]=await request(env,"/dashboards");
  assert.ok(board.design.pages.length);
  const scope="/metrics/volume/values?from=2028-02-29&to=2028-03-01";
  assert.equal(+(await request(env,scope)).points[0].exactValue,32);
}
try{
  const blob=run("git",["archive","--format=tar",predecessor],{maxBuffer:128*1024*1024});
  run("tar",["-x","-C",root,"-f","-"],{input:blob});
  // Use npm's own CLI so Windows and Linux run exactly the same install command.
  const npm=process.platform==="win32"?join(process.execPath,"..","node_modules/npm/bin/npm-cli.js"):null;
  run(npm?process.execPath:"npm",npm?[npm,"ci"]:["ci"],{cwd:root,stdio:"inherit"});
  run("dotnet",["publish","src/MetricHarbor","-c","Release","-o",join(root,"published")],
    {cwd:root,stdio:"inherit"});
  await isolated(async({env,sql,container,stop})=>{
    await verify(env);
    const rollback=performance.now();
    sql("create database restored");
    run("docker",["exec",container,"pg_restore","-U","postgres","-d","restored","-e","/tmp/before.dump"]);
    sql("\\connect restored\n\\set restored_database restored\n"+
      readFileSync("src/Persistence/Recovery/quarantine.sql","utf8"));
    assert.equal(sql("\\connect restored\nselect count(*) from integration_grants where not revoked;"+
      "select count(*) from projects where anonymous_viewer;select max(version) from schema_history"),"0\n0\n"+schema);
    const frozen={...env,Database__Connection:env.Database__Connection.replace("Database=postgres","Database=restored"),
      ASPNETCORE_URLS:env.Identity__Origin};
    // Start the restored binary on its original port only after the current host stops.
    await stop();
    await open(frozen,()=>verify(frozen));
    console.log("Upgrade verified and predecessor restored in",Math.round(performance.now()-rollback),"ms");
  },async({env,sql,container})=>{
    run("dotnet",[previous,"migrate"],{env,cwd:join(root,"published"),stdio:"inherit"});
    sql(readFileSync(join(root,"src/Persistence/Demo/setup.sql"),"utf8"));
    await open(env,async()=>{
      const [source]=await request(env,"/datasets");
      const receipt=await request(env,"/datasets/"+source.id+"/imports",{batchId:randomUUID(),
        mode:"upsert",schemaVersion:1,rows:[{observedAt:"2028-02-29T21:00:00Z",store:"west",
          region:"Central",count:7,revenue:35}]});
      assert.equal(receipt.inserted,1);
      await verify(env);
    });
    sql("update projects set public_address=gen_random_uuid(),anonymous_viewer=true;"+
      "insert into integration_grants(project_id,id,subject,profile,expires,author) "+
      "select '"+project+"',gen_random_uuid(),'fixture','viewer',now()+interval '1 day',id from users where portal;");
    run("docker",["exec",container,"pg_dump","-U","postgres","-Fc","-f","/tmp/before.dump","postgres"]);
  });
  console.log(predecessor,"rehearsal complete",Math.round(performance.now()-start),"ms");
}finally{
  rmSync(root,{recursive:true,force:true});
}
