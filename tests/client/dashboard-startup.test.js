import assert from "node:assert/strict";
import test from "node:test";
import {setImmediate as flush} from "node:timers/promises";
import {preload,seriesPath} from "../../client/page-query.js";
import {publicationDirectory} from "../../client/publication-directory.js";
import {parseRoute} from "../../client/routes.js";
import {date,projectZone} from "../../client/ui.js";
import {widgetColor} from "../../client/charts.js";
import {readingCalendar} from "../../client/series.js";

const project={id:crypto.randomUUID(),slug:"orders"};
const board={id:crypto.randomUUID(),name:"Orders monthly"};
const page={id:crypto.randomUUID(),name:"Store totals",sections:[{widgets:[{type:"kpi"}]}]};
const period={from:"2026-01-01",to:"2026-04-01"};
const publication={revision:7,design:{...period,pages:[page]}};
const hash="#"+project.id+"/overview/"+board.id;
const path="/dashboards/"+board.id;
const direct="/projects/"+project.id;
const names=direct+"/dashboards/names?limit=200&cursor=0";
const first=seriesPath(path,page.id,period,publication.revision,1,0);
const signal=new AbortController().signal;

test("malformed bookmarks and cancelled navigations do not fetch any dashboard resources",()=>{
  assert.equal(preload(assert.fail,hash+"/"+page.id+"/extra",signal,undefined,false,true).size,0);
  assert.equal(preload(assert.fail,hash,AbortSignal.abort(),undefined,false,true).size,0);
});

test("the project and published names start together on a bookmark, without listing all projects",async()=>{
  const pending=Promise.withResolvers();
  const requests=[];
  const lookup=publicationDirectory(async (url,method,body,revision,scope)=>{
    requests.push(url);
    assert.equal(scope,signal);
    return url===direct?pending.promise:[board];
  },parseRoute("/",hash,false),signal);
  assert.deepEqual(requests,[direct,names]);
  pending.resolve(project);
  assert.deepEqual(await lookup,{project,id:board.id,boardName:"monthly"});
});

test("slug links wait for a visible project and resolve names across pages, including collisions",async()=>{
  const route=parseRoute("/orders/monthly","",false);
  const directory="/projects?slug=orders";
  const requests=[];
  const populate=async url=>{
    requests.push(url);
    if(url===directory)return [project];
    if(url===names)return Array.from({length:200},(_,i)=>({id:crypto.randomUUID(),name:"Page "+i}));
    return [board];
  };
  assert.deepEqual(await publicationDirectory(populate,route,signal),{project,id:board.id,boardName:"monthly"});
  assert.deepEqual(requests,[directory,names,names.replace("cursor=0","cursor=200")]);
  assert.equal(await publicationDirectory(async url=>url===directory?[project]:
    [board,{...board,id:crypto.randomUUID()}],route,signal),null);
  const cancelled=new AbortController();
  for(const visible of [false,true]){
    const reads=[];
    const pending=publicationDirectory(async url=>{
      reads.push(url);
      return visible?[project]:[];
    },route,cancelled.signal);
    if(visible)cancelled.abort();
    assert.equal(await pending,null);
    assert.deepEqual(reads,[directory]);
  }
  for(const url of ["/orders","/orders/overview/templates","/orders/metrics","/admin"]){
    assert.equal(publicationDirectory(assert.fail,parseRoute(url,"",false),signal),null);
  }
});

test("member readings start after publication and defaults even while metric definitions are pending",async()=>{
  for(const named of [false,true]){
    const views=Promise.withResolvers(),metrics=Promise.withResolvers(),layout=Promise.withResolvers();
    const requests=[];
    let active;
    const controller=new AbortController();
    const early=preload(async (url,method,body,revision,scope)=>{
      requests.push(url);
      if(url===direct+path)return layout.promise;
      if(url.includes("/views?"))return views.promise;
      if(url.includes("/metrics?"))return metrics.promise;
      active=scope;
      return {};
    },hash+(named?"/store-totals":""),controller.signal,undefined,named,true,null);
    assert.equal(requests.length,3);
    assert.match(requests[1],/defaultsOnly=true$/);
    if(named)views.resolve([]);
    else layout.resolve(publication);
    await flush();
    assert.equal(requests.length,3);
    if(named)layout.resolve(publication);
    else views.resolve([{default:true,page:"another"}]);
    await flush();
    assert.equal(requests.length,4);
    assert.equal(requests.at(-1),direct+first);
    assert.ok(early.has(first));
    controller.abort();
    assert.equal(active.aborted,true);
    metrics.resolve([]);
  }
});

test("saved, shared, hidden and unavailable selections never trigger a speculative member reading",async()=>{
  for(const scenario of [
    {views:[{default:true,page:page.id,publication:7}]},
    {views:[{default:true,page:page.id,publication:6}]},
    {views:null},{failure:true},{cancel:true},{state:{reloadPeriod:period}},
    {state:{selectionScope:{view:"mine"}}},{state:{detail:true}},{state:{usePublished:7}},
    {fragment:"#view=saved-example"},{fragment:"#view=%7B%7D"},
    {section:{visibility:"records"}},{section:{panel:{}}},{section:{year:2026}},
  ]){
    const controller=new AbortController();
    const requests=[];
    const early=preload(async url=>{
      requests.push(url);
      if(url.includes("/views?")){
        if(scenario.failure)throw Error("Unavailable");
        if(scenario.cancel)controller.abort();
        return scenario.views===undefined?[]:scenario.views;
      }
      if(url===direct+path)return {...publication,design:{...period,pages:[
        {...page,sections:[{...page.sections[0],...scenario.section}]}
      ]}};
      return [];
    },hash,controller.signal,scenario.state?.reloadPeriod,false,true,scenario.state,scenario.fragment);
    await flush();
    assert.equal(early.has(first),false);
    assert.equal(requests.some(url=>url.includes("/series?")),false,JSON.stringify(scenario));
  }
});

test("shared delivery date formatting follows project time zones and switches back to UTC on invalid zones",()=>{
  for(const name of ["UTC","Pacific/Auckland","America/Toronto","bad zone"]){
    projectZone(name);
    for(const iso of ["2026-02-01T22:15:00Z","2026-09-01T22:15:00Z"]){
      assert.equal(date(iso),new Date(iso).toLocaleString(undefined,{
        timeZone:name==="bad zone"?"UTC":name,timeZoneName:"short"
      }));
    }
  }
  assert.equal(date(null),"—");
});

test("sibling plots keep independent dates and respect calendar overrides",()=>{
  const series={interval:"day",from:"2028-02-28",to:"2028-03-02"};
  const days=readingCalendar(series);
  days.pop();
  assert.deepEqual(readingCalendar(series),["2028-02-28","2028-02-29","2028-03-01"]);
  assert.deepEqual(readingCalendar(series,{holidays:["2028-02-29"]}),["2028-02-28","2028-03-01"]);
  assert.deepEqual(readingCalendar({...series,interval:"month"}),["2028-02-01","2028-03-01"]);
  assert.deepEqual(readingCalendar({...series,from:"2028-03-01"}),["2028-03-01"]);
});

test("siblings share palette checks only for the same theme and color in one render pass",async()=>{
  const dataset={theme:"light"};
  const light={"--panel":"#ffffff","--chart-line":"#003355","--chart-bar":"#554400"};
  const dark={"--panel":"#000000","--chart-line":"#abcdef"};
  let reads=0;
  globalThis.document={documentElement:{dataset}};
  globalThis.getComputedStyle=()=>{
    reads++;
    const palette=dataset.theme==="dark"?dark:light;
    return {getPropertyValue:key=>palette[key]||""};
  };
  try{
    assert.equal(widgetColor({type:"line"}),"#003355");
    assert.equal(widgetColor({type:"line"}),"#003355");
    assert.equal(reads,1);
    assert.equal(widgetColor({type:"bar"}),"#554400");
    assert.equal(widgetColor({type:"bar",color:"#770000"}),"#770000");
    dataset.theme="dark";
    assert.equal(widgetColor({type:"line"}),"#abcdef");
    await Promise.resolve();
    dark["--chart-line"]="#ddeeff";
    assert.equal(widgetColor({type:"line"}),"#ddeeff");
  }finally{
    delete globalThis.document;
    delete globalThis.getComputedStyle;
  }
});
