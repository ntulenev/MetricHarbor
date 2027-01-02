import {test} from "node:test";
import assert from "node:assert/strict";
import {profileFor,releaseMatrix,targetSchema,verifyLedger,verifyModern,
  verifyRetirement} from "../predecessor-fixture.mjs";

test("the upgrade matrix enables only features present in the tagged binary",()=>{
  assert.deepEqual(releaseMatrix,["v2.12.1","v2.13.0-rc.1","v2.13.0-rc.2",
    "v2.14.0-rc.1","v2.15.0-rc.1","v2.16.0-rc.1"]);
  const profiles=releaseMatrix.map(profileFor);
  assert.deepEqual(profiles.map(item=>item.schema),[24,26,26,27,28,29]);
  for(const [index,item] of profiles.entries()){
    assert.ok(item.modern);
    assert.equal(item.alerts,index>=1);
    assert.equal(item.views,index>=3);
    assert.equal(item.editions,index>=4);
    assert.equal(item.schedules,index>=5);
  }
  assert.equal(profileFor("v2.2.0").schema,19);
  assert.equal(profileFor("v2.12.0").modern,false);
  assert.equal(targetSchema,34);
  for(const tag of ["v4.0.0-rc.7","v4.0.0-rc.8"]){
    assert.equal(profileFor(tag).schema,34);
    assert.equal(profileFor(tag).visual,true);
  }
  for(const tag of ["v4.0.0-rc.3","v4.0.0-rc.4","v4.0.0-rc.5","v4.0.0-rc.6"]){
    assert.equal(profileFor(tag).schema,33);
    assert.equal(profileFor(tag).visual,true);
  }
  for(const tag of ["v4.0.0-rc.1","v4.0.0-rc.2"])assert.equal(profileFor(tag).schema,32);
  assert.equal(profileFor("v3.5.0-rc.1").schema,31);
  assert.equal(profileFor("v3.8.0-rc.1").schema,32);
  assert.equal(profileFor("v3.0.0").schema,30);
  assert.equal(profileFor("v3.0.0").modern,true);
  assert.equal(profileFor("v3.0.1").schema,30);
  assert.equal(profileFor("v3.0.1").visual,false);
  assert.equal(profileFor("v3.1.0-rc.1").visual,true);
  for(const tag of ["v3.1.0","v3.2.0","v3.3.0"]){
    assert.deepEqual(profileFor(tag),{tag,schema:30,modern:true,
      visual:true,alerts:true,views:true,editions:true,schedules:true});
  }
  assert.throws(()=>profileFor("v3.1.0~1"));
  for(const tag of ["main","v2.12.1~1","--help","v2.16.0","v3.0.0-rc.1"])assert.throws(()=>profileFor(tag));
});

test("ledger verification rejects missing, additional and repeated migrations",()=>{
  const versions=Array.from({length:targetSchema},(_,i)=>i+1);
  assert.deepEqual(verifyLedger(()=>versions.join("\r\n"),targetSchema),versions);
  for(const invalid of [versions.slice(1),[...versions,targetSchema+1],[1,...versions],[]])
    assert.throws(()=>verifyLedger(()=>invalid.join("\n"),targetSchema));
});

test("rollback checks require a revoked grant, a held edition and a paused schedule",async()=>{
  const fixture={members:[{userId:"one",role:"viewer"}],grant:"sample",revoked:"former",source:{id:"dataset"},edition:"report",correction:"replacement",publication:3,
    presentations:[null],scheduled:true,team:{id:"shared",team:true,default:false,revision:1,selection:{}},
    personal:{id:"mine",team:false,default:true,revision:1,selection:{}}};
  const responses={
    "/members":structuredClone(fixture.members),
    "/integrations":[{id:"sample",revoked:true,datasets:["dataset"]},{id:"former",revoked:true}],
    "/views/shared":{...fixture.team,publication:3},
    "/views/mine":{...fixture.personal,publication:3},
    "/editions/report":{publication:3,status:"draft",readings:[{data:{points:[{exactValue:"20"}]}}]},
    "/editions/replacement":{publication:3,previous:"report",status:"draft",
      readings:[{data:{points:[{exactValue:"20"}]}}]},
    "/reviews":[{view:"shared",cadence:{enabled:false},viewRevision:1}],
    "/reviews/notifications":{subscribed:false}
  };
  const api=async(path,{status}={})=>status===404?undefined:responses[path];
  await verifyModern(api,fixture,true);
  for(const [entry,property,changed] of [
    [responses["/members"][0],"role","admin"],
    [responses["/integrations"][1],"revoked",false],
    [responses["/integrations"][0],"revoked",false],
    [responses["/editions/report"],"status","published"],
    [responses["/editions/replacement"],"previous","another"],
    [responses["/editions/report"].readings[0],"presentation",{type:"line"}],
    [responses["/editions/replacement"].readings[0],"presentation",{type:"kpi"}],
    [responses["/reviews"][0].cadence,"enabled",true],
    [responses["/reviews/notifications"],"subscribed",true]
  ]){
    const original=entry[property];
    entry[property]=changed;
    await assert.rejects(verifyModern(api,fixture,true));
    entry[property]=original;
  }
});

test("replacement approval checks retire old addresses and reject a reused address",async t=>{
  const env={ASPNETCORE_URLS:"https://example.invalid"};
  const fixture={dashboard:"board",widget:"count",publication:3,address:"old",revision:2};
  let active=false,chosen="new";
  const api=async(path,options={})=>{
    if(path==="")return {revision:3,anonymousViewer:false};
    if(options.method!=="PUT")return {publications:[]};
    active=options.body.publications.length>0;
    return {publicAddress:active?chosen:null,revision:4};
  };
  t.mock.method(globalThis,"fetch",async url=>{
    const {pathname}=new URL(url);
    if(pathname.startsWith("/public/v1/"))return new Response(null,{status:410});
    if(active&&pathname==="/public/v2/projects/new/dashboards")return Response.json([{id:"board"}]);
    if(active&&pathname==="/public/v2/projects/new/dashboards/board/widgets/count/data")
      return Response.json({points:[{exactValue:"32"}]});
    return new Response(null,{status:404});
  });
  await verifyRetirement(env,api,fixture);
  assert.equal(active,false);
  chosen="old";
  await assert.rejects(verifyRetirement(env,api,fixture));
});
