import {promisify} from "node:util";
import {execFile} from "node:child_process";
import {mkdirSync,readFileSync} from "node:fs";
import {join} from "node:path";
import {randomUUID} from "node:crypto";
import assert from "node:assert/strict";
import {isolated} from "../build/isolated.mjs";

export async function transfer({env,full,id,owner,dir}){
  const destination=join(dir,"incoming");
  mkdirSync(destination);
  const call=(env,...args)=>promisify(execFile)(process.execPath,["build/backup-worker.mjs",...args],
    {env,windowsHide:true,timeout:240000}).catch(error=>{
      if(process.env.HARBOR_TEST_DIAGNOSTICS)console.error(error.stderr);
      throw error;
    });
  await call(env,"--download",full.id,id,owner,join(destination,full.id+".mhb"));
  await isolated(async({container,sql,origin,token})=>{
    sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
    const project=sql("select project_id from projects where slug='engineering'");
    const account=sql("select id from users where portal");
    assert.notEqual(account,owner);
    const target={...env,HARBOR_TEST_CONTAINER:container,HARBOR_BACKUP_DIR:destination};
    const args=["--register",full.id,project,account];
    await assert.rejects(call(target,...args));
    sql("insert into backup_operators values('"+project+"','"+account+"')");
    await call(target,...args);
    for(const action of ["verify","recover"]){
      const response=await fetch(origin+"/api/v1/projects/"+project+"/workspace/"+action+"/"+randomUUID(),{
        method:"POST",headers:{connection:"close",authorization:"Bearer "+await token("owner"),"content-type":"application/json"},
        body:JSON.stringify({id:full.id,slug:"transferred",name:"Transferred"})
      });
      assert.equal(response.status,200);
      await call(target,"--once");
    }
    assert.equal(sql("select migration_panel('"+project+"','"+account+"')->>'verified'"),"");
    const backups=async()=>{
      const response=await fetch(origin+"/api/v1/projects/"+project+"/workspace/backups",{
        headers:{authorization:"Bearer "+await token("owner")}});
      assert.equal(response.status,200);
      return response.json();
    };
    const panel=await backups();
    assert.equal(panel.latest,null);
    assert.equal(panel.jobs.find(job=>job.id===full.id).imported,true);
    const local=sql("select gen_random_uuid()");
    sql("insert into project_jobs(id,project_id,owner_id,operation,input_revision,stage,result,verified_at,expires_at) "+
      "values('"+local+"','"+project+"','"+account+"','backup',3,'complete',jsonb_build_object('source','"+project+"'::text),now(),now()+interval '1 day')");
    const current=await backups();
    assert.ok(current.latest.verified_at);
    assert.equal(current.jobs.find(job=>job.id===local).imported,false);
    const refused=await fetch(origin+"/api/v1/projects/"+project+"/workspace/expire/"+randomUUID(),{
      method:"POST",headers:{authorization:"Bearer "+await token("owner"),"content-type":"application/json"},
      body:JSON.stringify({id:local})});
    assert.equal(refused.status,409);
    const pid=sql("select project_id from projects where slug='transferred' and not anonymous_viewer");
    assert.ok(pid&&pid!==id);
    assert.equal(sql("select user_id from memberships where project_id='"+pid+"'"),account);
    assert.equal(sql("select count(*) from observations where project_id='"+pid+"'"),"42");
    assert.equal(sql("select count(*) from integration_grants where project_id='"+pid+"'"),"0");
  });
  console.log("Portable package, independent installation and new administrator passed");
}
