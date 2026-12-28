import assert from "node:assert/strict";
import {rmSync} from "node:fs";
import {randomBytes,randomUUID} from "node:crypto"
import {resolve,join} from "node:path"
import {mkdirSync} from "node:fs"
import {execFileSync} from "node:child_process"
import {readFileSync,readdirSync} from "node:fs"
import {setTimeout as delay} from "node:timers/promises"
const docker=(args,input)=> execFileSync("docker",args,{input,encoding:"utf8",stdio:["pipe","pipe","pipe"],windowsHide:true}).trim()
const scratch=resolve("src/Host.Tests/bin/TestRuns/legacy-"+randomUUID())
mkdirSync(scratch,{recursive:true})
const tag="v1.3.0"
const blob=execFileSync("git",["archive","--format=tar",tag,"src/Directory.Build.props","src/Persistence/Migrations","src/Persistence/Operations","src/Persistence/Demo","tests/version.mjs","build/backup-worker.mjs","build/package.mjs"])
execFileSync("tar",["-x","-C",scratch,"-f","-"],{input:blob})
const dir=join(scratch,"src/Persistence/Migrations/")
const container=docker(["run","-d","--rm","--network","none","--tmpfs","/var/lib/postgresql/data","-e","POSTGRES_HOST_AUTH_METHOD=trust","postgres:17-alpine"])
try{
 const sql=input=>docker(["exec","-i",container,"psql","-X","-qAt","-v","ON_ERROR_STOP=1","-U","postgres"],input)
 for(let i=0;i<80;i++){try{if(docker(["exec",container,"pg_isready","-U","postgres","-h","127.0.0.1"]).includes("accepting"))break}catch{}await delay(400)}
 sql("create table schema_history(version int primary key);\n"+readdirSync(dir).filter(f=>f.endsWith(".sql")).sort().map((f,i)=>readFileSync(dir+f,"utf8")+"\ninsert into schema_history values("+(i+1)+");").join("\n")+"\n"+readFileSync(join(scratch,'src/Persistence/Demo/setup.sql'),'utf8'))
 console.log('Isolated synthetic state',sql("select max(version),(select count(*) from observations) from schema_history"))
 const env={...process.env,HARBOR_TEST_CONTAINER:container,HARBOR_BACKUP_DIR:scratch,HARBOR_BACKUP_KEY:randomBytes(32).toString('base64')}
const p=sql("select project_id from projects where slug='online-store'"),u=sql("select id from users where portal")
sql("insert into backup_operators values('"+p+"','"+u+"')")
const run=(cwd,a,v={})=>{const id=JSON.parse(sql("select workspace_run('"+p+"','"+u+"','"+a+"',gen_random_uuid(),'"+JSON.stringify(v)+"')")).id
console.log(execFileSync(process.execPath,["build/backup-worker.mjs","--once"],{env,cwd,encoding:"utf8",stdio:["pipe","pipe","pipe"],windowsHide:true,timeout:60000}).trim())
return id}
const full=run(scratch,"backup")
const config=run(scratch,"configuration")
const migrations="src/Persistence/Migrations/"
sql("begin;\n"+readdirSync(migrations).filter(f=>f.endsWith(".sql")).sort().slice(11).map((f,i)=>readFileSync(migrations+f,"utf8")+"\ninsert into schema_history values("+(i+12)+");").join("\n")+"\ncommit;")
console.log('upgraded to',sql("select max(version) from schema_history"))
for(const [id,slug] of [[full,'full-copy'],[config,'config-copy']]){
run(process.cwd(),'verify',{id})
run(process.cwd(),'recover',{id,slug,name:slug})
console.log(slug,'format,release',sql("select result->>'format',result->>'release' from project_jobs where id='"+id+"'"))
assert.equal(sql("select count(*),sum((payload#>>'{count,Text}')::numeric),sum((payload#>>'{count,Text}')::numeric) filter(where observed_at::date='2028-02-29') from observations join projects using(project_id) where slug='"+slug+"'"),slug==='full-copy'?"42|335|25":"0||")
assert.equal(sql("select count(published), (select count(*) from memberships join projects using(project_id) where slug='"+slug+"' and role='admin'),bool_or(anonymous_viewer) from dashboards join projects using(project_id) where slug='"+slug+"'"),slug==="full-copy"?"1|1|f":"0|1|f")
}
} catch(e) {console.error(e.stderr||e.message);process.exitCode=1}finally{if(/^[a-f0-9]{64}$/.test(container)) docker(["rm","-fv",container]);rmSync(scratch,{recursive:true,force:true})}
