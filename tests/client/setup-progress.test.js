import test from "node:test";
import assert from "node:assert/strict";
import {canSetUp,setupProgress} from "../../client/setup-progress.js";
import {guideTopics,pageTopic} from "../../client/nerpa-topics.js";
import {parseRoute,projectPath} from "../../client/routes.js";
import {publicationDirectory} from "../../client/publication-directory.js";

test("only active project managers and editors receive a setup route",()=>{
  for(const role of ["admin","editor"]){
    assert.equal(canSetUp(role,false,false,false),true);
    assert.equal(canSetUp(role,true,false,false),false);
    assert.equal(canSetUp(role,false,true,false),false);
    assert.equal(canSetUp(role,false,false,true),false);
  }
  for(const role of [undefined,"viewer","service","portal"])assert.equal(canSetUp(role,false,false,false),false);
  const keys=guideTopics(["overview","overview/setup","metrics"],false,true);
  assert.equal(pageTopic("overview","setup",false,keys),"overview/setup");
  assert.equal(pageTopic("overview","setup",false,["overview","metrics"]),"overview");
});

test("setup bypasses publication lookup without shadowing a dashboard named Setup",()=>{
  const path=projectPath("example","overview/setup");
  const route=parseRoute(path,"",false);
  assert.equal(route.id,"setup");
  assert.equal(publicationDirectory(()=>assert.fail("Unexpected data request"),route,new AbortController().signal),null);
  assert.equal(parseRoute("/example/setup","",false).alias,"setup");
});

test("setup follows actual work across accounts, empty datasets and publication",()=>{
  const initial={admin:false,datasets:[],metric:false,published:false};
  const editor=setupProgress(initial);
  assert.equal(editor.completed,0);
  assert.equal(editor.next.path,"");
  assert.ok(editor.tasks.every(task=>!task.path));
  assert.equal(setupProgress({...initial,admin:true}).next.path,"datasets/new");
  const defined={...initial,datasets:[{first:null}]};
  assert.equal(setupProgress(defined).next.path,"deliveries");
  assert.equal(setupProgress({...defined,datasets:[{id:"ledger"}]}).next.path,"deliveries/ledger");
  assert.equal(setupProgress({...defined,datasets:[{id:"ledger"},{id:"other"}]}).next.path,"deliveries");
  const delivered={...defined,datasets:[...defined.datasets,{first:"2028-02-29"}]};
  assert.equal(setupProgress(delivered).next.path,"metrics/new/guided");
  const metric={...delivered,metric:true};
  assert.equal(setupProgress(metric).next.path,"overview/setup/starter");
  assert.equal(parseRoute(projectPath("example",setupProgress(metric).next.path),"",false).sub,"starter");
  const draft={...metric,draft:"sample-draft"};
  assert.equal(setupProgress(draft).next.path,"design/sample-draft");
  const published=setupProgress({...metric,published:true});
  assert.equal(published.next,undefined);
  assert.equal(published.completed,5);
  assert.equal(setupProgress({...draft,datasets:[]}).next.path,"");
});
