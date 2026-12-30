import test from "node:test";
import assert from "node:assert/strict";
import {parseRoute,projectPath,routeNames,resolveName,publicationPath} from "../../client/routes.js";

const project={slug:"sales",id:"eff54666-3c83-4d01-a019-db4fa78972d1"};
const board={name:"Sales reports",id:"51111111-f425-480e-8435-465f59352afb"};
const page={name:"Delivery & quality",id:"f719ffff-8432-44d0-bfe5-402426421afd"};

test("workspace URLs use project codes and readable report and page names",()=>{
  assert.equal(projectPath("sales","overview"),"/sales");
  const names=routeNames([board],project.slug), pages=routeNames([page]);
  const path=publicationPath(project,board.id,names.get(board.id),pages.get(page.id));
  assert.equal(path,"/sales/reports/delivery-quality");
  const route=parseRoute(path+"/","",false);
  assert.equal(route.slug,project.slug);
  assert.equal(resolveName(names,route.alias),board.id);
  assert.equal(resolveName(pages,route.sub),page.id);
  assert.equal(resolveName(names,"no-such-report"),"");
});

test("colliding and reserved names never silently choose the first dashboard",()=>{
  const second={...board,id:board.id.slice(0,9)+"5425-480e-8435-465f59352afb",name:"Répôrts!"};
  const items=[board,second,{name:"Metrics",id:page.id},{name:"📊",id:project.id}];
  const names=routeNames(items,project.slug);
  assert.equal(new Set(names.values()).size,4);
  assert.deepEqual(names,routeNames([...items].reverse(),project.slug));
  assert.equal(resolveName(names,"reports"),"");
  for(const [id,slug] of names){
    const route=parseRoute(projectPath(project.slug,slug),"",false);
    assert.equal(resolveName(names,route.alias),id);
  }
  assert.equal(projectPath("api"),"/projects/api");
  assert.equal(parseRoute("/projects/admin/metrics","",false).slug,"admin");
  assert.equal(parseRoute("/admin","",false).pid,"admin");
});

test("old bookmarks and public addresses retain identifiers and invalid paths fail closed",()=>{
  const hash="#"+project.id+"/overview/"+board.id+"/"+page.id;
  for(const external of [false,true]){
    const route=parseRoute("/",hash,external);
    assert.deepEqual([route.pid,route.id,route.sub],[project.id,board.id,page.id]);
  }
  assert.equal(publicationPath(project,board.id,undefined,page.id),hash);
  assert.equal(parseRoute("/sales","",true).pid,"");
  for(const url of ["/bad%2froute","/sales/reports/a/b","/sales/metrics/..","/sales//test"])
    assert.equal(parseRoute(url,"",false),null);
  assert.equal(parseRoute("/","#"+project.id+"/overview/../../private",false),null);
});
