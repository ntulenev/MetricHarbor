// Run manually with --verify for correctness only, or explicitly opt in to --measure.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash,randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
import {isolated} from "../build/isolated.mjs";
import {catalogCases,checkCatalog,retained,summarizeCatalog} from "./catalog-cases.mjs";
import {project} from "./predecessor-fixture.mjs";
import {versionTag} from "./version.mjs";

const mode=process.argv[2];
if(process.argv.length!==3||!["--verify","--measure"].includes(mode))
  throw new Error("Specify --verify for correctness or --measure for a separate local experiment.");
delete process.env.HARBOR_DLL;
await isolated(async({origin,sql,token,dll})=>{
  const build=createHash("sha256").update(readFileSync(dll)).digest("hex");
  const deployed=await (await fetch(origin+"/version")).json();
  assert.equal(deployed.tag,versionTag);
  sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
  const root=origin+"/api/v1/projects/"+project;
  const owner=await token("owner"),reader=await token("reader");
  const setup=async(path,{body,status=200,revision}={})=>{
    const response=await fetch(root+path,{method:body?"POST":"GET",headers:{
      authorization:"Bearer "+owner,"content-type":"application/json",
      ...(revision?{"if-match":'"'+revision+'"'}:{})
    },body:JSON.stringify(body)});
    assert.equal(response.status,status);
    return response.json();
  };
  const [board]=await setup("/dashboards");
  const page=board.design.pages[0];
  const field=page.sections[0].widgets[0].filterField;
  assert.ok(field);
  const scope=new URLSearchParams({dashboard:board.id,page:page.id,publication:board.revision,
    from:"2028-02-29",to:"2028-03-01",["filter."+field]:"north"});
  const id=randomUUID(),path="/editions/"+id;
  const draft=await setup(path+"?"+scope,{body:{},status:201});
  const published=await setup(path+"/publish",{body:{reason:"Checked all readings"},revision:draft.revision});
  assert.equal(published.status,"published");

  // Clone the synthetic capture only inside this disposable project. A tied capture time stresses paging.
  sql(`insert into report_editions(project_id,id,dashboard_id,page_id,publication,title,revision,status,
    captured_at,expires_at,incomplete,previous_id,definition,published_at)
    select project_id,seed.uuid,dashboard_id,page_id,publication,title,revision,status,captured_at,
    expires_at,incomplete,previous_id,jsonb_set(definition,'{Id,Value}',to_jsonb(seed.uuid)),published_at
    from report_editions cross join (select gen_random_uuid() uuid from generate_series(1,${retained-1})) seed
    where project_id='${project}' and id='${id}'`);
  const capacity=await setup("/reviews/capacity");
  assert.equal(capacity.limit,retained);
  assert.equal(capacity.plan.published,retained);

  const cases=catalogCases(id);
  const options={headers:{authorization:"Bearer "+reader}};
  const urls=cases.map(({cursor,limit,q})=>root+"/editions/catalog?"+
    new URLSearchParams({cursor,limit,...(q?{q}:{})}));
  const read=async url=>{
    const response=await fetch(url,options);
    assert.equal(response.status,200);
    return response.arrayBuffer();
  };
  const decode=body=>JSON.parse(new TextDecoder().decode(body));
  const expected=sql(`select id from report_editions where project_id='${project}'
    and status='published' order by captured_at desc,id`).split(/\r?\n/);
  assert.equal(expected.length,retained);
  assert.ok(expected.includes(id));
  const inventory=createHash("sha256").update(expected.join("")).digest("hex").toUpperCase();
  for(const [index,scenario] of cases.entries()){
    const result=decode(await read(urls[index]));
    checkCatalog(scenario,result,expected);
    if(!scenario.q)assert.equal(result.inventory,inventory);
  }
  if(mode==="--verify"){
    const page=cases.find(s=>s.name==="first");
    for(let cursor=0;cursor<retained;cursor+=page.limit){
      const params=new URLSearchParams({cursor,limit:page.limit});
      const result=decode(await read(root+"/editions/catalog?"+params));
      checkCatalog({...page,cursor},result,expected);
      assert.equal(result.inventory,inventory);
    }
    console.log("Verified 200 independent IDs, every page, inventory, exact and absent searches.");
    return;
  }

  const rounds=40;
  const samples=cases.map(()=>[]);
  for(let round=0;round<rounds;round++){
    for(let offset=0;offset<cases.length;offset++){
      const index=(round+offset)%cases.length;
      const start=performance.now();
      const body=await read(urls[index]);
      const ms=performance.now()-start;
      checkCatalog(cases[index],decode(body),expected);
      samples[index].push({ms,bytes:body.byteLength});
    }
  }
  const commit=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
  console.log(JSON.stringify({version:versionTag,workingTreeCommit:commit,assemblySha256:build,
    dirty:!!execFileSync("git",["status","--porcelain"],{encoding:"utf8"}).trim(),configuration:"Debug",retained,concurrency:1,
    cases:cases.map(({name},index)=>({name,...summarizeCatalog(samples[index])}))},null,2));
});
