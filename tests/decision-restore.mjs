// Opt-in only. Both databases live inside a disposable fixture with synthetic data.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
import {isolated} from "../build/isolated.mjs";
import {project,seedModern,targetSchema,verifyLedger,verifyModern,verifyReading} from "./predecessor-fixture.mjs";

await isolated(async({env,origin,container,sql,token,stop,restart})=>{
  sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
  const api=async(path,{subject="owner",body,method=body?"POST":"GET",status=200,revision}={})=>{
    const response=await fetch(origin+"/api/v1/projects/"+project+path,{method,headers:{
      authorization:"Bearer "+await token(subject),"content-type":"application/json",
      ...(revision?{"if-match":'"'+revision+'"'}:{})
    },body:JSON.stringify(body)});
    const result=await response.json();
    assert.equal(response.status,status,method+" "+path+" "+response.status+" "+result.code);
    return result;
  };
  const [dataset]=await api("/datasets");
  await api("/datasets/"+dataset.id+"/imports",{body:{batchId:randomUUID(),mode:"upsert",schemaVersion:1,
    rows:[{observedAt:"2028-02-29T21:00:00Z",store:"west",region:"Central",count:7,revenue:35}]}});
  const [board]=await api("/dashboards");
  const fixture=await seedModern(env,api,{schema:targetSchema,visual:true,views:true,
    alerts:true,editions:true,schedules:true},dataset,board);
  await verifyModern(api,fixture);
  const report="/editions/"+fixture.edition;
  const before=await api(report);
  const decision=await api("/decisions",{status:201,body:{edition:before.id,
    widget:before.readings[0].widget,point:0,note:"Check delivery count"}});
  const path="/decisions/"+decision.id;
  const assigned=await api(path,{method:"PUT",revision:decision.revision,
    body:{action:"assign",owner:decision.actor,due:"2028-03-05"}});
  const history=await api(path+"/history");
  assert.equal(history.total,2);
  await stop();
  const run=(...args)=>execFileSync("docker",["exec",container,...args],{windowsHide:true});
  run("pg_dump","-U","postgres","-Fc","-f","/tmp/decisions.dump","postgres");
  sql("create database decision_restore");
  run("pg_restore","-U","postgres","-d","decision_restore","-e","/tmp/decisions.dump");
  const restored=input=>sql("\\connect decision_restore\n"+input);
  verifyLedger(restored,targetSchema);
  restored("\\set restored_database decision_restore\n"+
    readFileSync("src/Persistence/Recovery/quarantine.sql","utf8"));
  assert.equal(restored("select count(*) from report_decisions"),"2");
  const original=env.Database__Connection;
  env.Database__Connection=original.replace("Database=postgres","Database=decision_restore");
  assert.notEqual(env.Database__Connection,original);
  await restart(false);
  await verifyModern(api,fixture,true);
  await verifyReading(api,"reader");
  assert.equal((await api("/decisions")).total,0);
  await api(path,{status:404});
  await api(path+"/history",{status:404});
  await api(path,{method:"PUT",body:{action:"close"},revision:assigned.revision,status:404});
  const held=await api(report);
  assert.deepEqual(held.readings,before.readings);
  await api(report+"/publish",{body:{reason:"Verified private restoration"},revision:held.revision});
  assert.deepEqual(await api(path),assigned);
  assert.deepEqual(await api(path+"/history"),history);
  assert.equal((await api("/decisions")).total,1);
  await api(path,{subject:"reader",status:403});
  await api(path,{subject:"review-reader",status:403});
  await api("/editions/"+fixture.correction,{subject:"reader",status:404});
  assert.deepEqual((await api(report,{subject:"reader"})).readings,before.readings);
  assert.equal(sql("select count(*) from report_editions where status='published'"),"2");
  console.log("Restored readings, quarantine, private history and explicit reapproval passed");
},async({env})=>{env.Identity__AllowPublicViewing="true";});
