import assert from "node:assert/strict";
import {p95} from "./capacity-controls.mjs";

// Injected by Playwright in the disposable context only. Observe fetch at the call
// site and at JSON delivery without intercepting network traffic or disabling cache.
export function installTrace() {
  const now=()=>Math.round(performance.now());
  const requests=[],tasks=[],events=[],gaps=[],frames=[];
  const resources=()=>performance.getEntriesByType("resource");
  const lifecycle=event=>events.push([event.type,now(),document.visibilityState]);
  events.push(["init",now(),document.visibilityState]);
  for(const name of ["visibilitychange","freeze","resume","DOMContentLoaded"])
    document.addEventListener(name,lifecycle);
  for(const name of ["pageshow","pagehide"])addEventListener(name,lifecycle);
  new PerformanceObserver(list=>{
    for(const entry of list.getEntries())tasks.push([Math.round(entry.startTime),Math.round(entry.duration)]);
  }).observe({type:"longtask",buffered:true});
  const heartbeat=50;
  let previous=now();
  const timer=setInterval(()=>{
    const at=now();
    if(at-previous>heartbeat*2)gaps.push([previous,at]);
    previous=at;
  },heartbeat);
  const originalFrame=window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame=callback=>originalFrame(time=>{
    frames.push(now());
    return callback.call(window,time);
  });
  const originalFetch=window.fetch.bind(window);
  window.fetch=(input,init)=>{
    const url=new URL(input instanceof Request?input.url:input,location.href);
    const path=url.pathname;
    if(url.origin!==location.origin || !(path.startsWith("/api/v1/") || path==="/version"))
      return originalFetch(input,init);
    const part=path.split("/").at(-1);
    const route=/^\/api\/v1\/projects\/[^/]+$/.test(path)?"projects":
      ["me","projects","metrics","series","version"].includes(part)?part:"publication";
    const row={route,call:now(),url:url.href};
    requests.push(row);
    return originalFetch(input,init).then(response=>{
      row.headers=now();
      row.status=response.status;
      row.trace=response.headers.get("X-Trace-Id");
      const json=response.json.bind(response);
      response.json=async()=>{
        row.decode=now();
        try{return await json();}finally{row.decoded=now();}
      };
      return response;
    });
  };
  window.harborSnapshot=()=>{
    clearInterval(timer);
    const timings=resources();
    const documentEntry=performance.getEntriesByType("navigation")[0];
    const web=e=>({start:Math.round(e.startTime),sent:Math.round(e.requestStart),
      firstByte:Math.round(e.responseStart),end:Math.round(e.responseEnd),bytes:e.transferSize});
    const assets=timings.filter(e=>/\/(app\.js|app\.css|ui\.js|workspace\.js|chart-engine\.js|designer-grid\.js)$/.test(new URL(e.name).pathname))
      .map(e=>({file:new URL(e.name).pathname.split("/").at(-1),...web(e)}));
    const calls=requests.map(({url,...record})=>{
      const entry=timings.find(e=>e.name===url);
      const server={};
      for(const field of entry?.serverTiming??[]){
        if(["app","db","sql","pool","locks"].includes(field.name))
          server[field.name]=Number(field.description||field.duration);
      }
      return {...record,server,...(entry?web(entry):{})};
    });
    const plots=Math.round(performance.getEntriesByName("harbor-plots")[0].startTime);
    // Validation waits for the entire wave. Do not assign a slower peer's tail
    // to the already finished page. A callback can straddle the timing boundary.
    return {origin:performance.timeOrigin,document:web(documentEntry),assets,calls,
      tasks:tasks.filter(([s])=>s<plots).map(([s,d])=>[s,Math.min(d,plots-s)]),
      events:events.filter(([,at])=>at<=plots),
      gaps:gaps.filter(([s])=>s<plots).map(([s,e])=>[s,Math.min(e,plots)]),
      frames:frames.filter(at=>at<=plots).slice(-12),
      data:Math.round(performance.getEntriesByName("harbor-data")[0].startTime),plots};
  };
}

// A midpoint with an explicit error bound keeps the browser clock independent
// from the controller. No timestamps from one machine are assumed to be local.
export async function clockOffset(page) {
  const samples=[];
  for(let i=0;i<5;i++){
    const start=performance.now();
    const remote=await page.evaluate(()=>performance.timeOrigin+performance.now());
    const end=performance.now();
    samples.push({offset:(start+end)/2-remote,uncertainty:(end-start)/2});
  }
  return samples.sort((a,b)=>a.uncertainty-b.uncertainty)[0];
}

export async function browserProbe(page) {
  const cdp=await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  await page.addInitScript(installTrace);
  const metrics=async()=>{
    const {metrics}=await cdp.send("Performance.getMetrics");
    return Object.fromEntries(metrics.filter(m=>["LayoutDuration","RecalcStyleDuration","ScriptDuration",
      "TaskDuration","LayoutCount","RecalcStyleCount"].includes(m.name)).map(m=>[m.name,m.value]));
  };
  let before;
  return {
    async begin(){before=await metrics();},
    async finish(){
      const trace=await page.evaluate(()=>window.harborSnapshot());
      const after=await metrics();
      trace.work={};
      for(const [name,value] of Object.entries(after)){
        // Renderer counters can reset when a navigation swaps processes.
        trace.work[name]=Math.round((value-(before[name]<=value?before[name]:0))*(name.endsWith("Duration")?1000:1));
      }
      return trace;
    }
  };
}

export function linkRequests(trace, privateLinks) {
  const routes=["me","projects","publication","metrics","series"];
  for(const route of routes){
    const hits=trace.calls.filter(x=>x.route===route);
    assert.equal(hits.length,1,"Unexpected request count for "+route);
    const [hit]=hits;
    assert.equal(hit.status,200);
    assert.ok([hit.call,hit.start,hit.firstByte,hit.end,hit.headers,hit.decode,hit.decoded,
      ...["app","db","pool","locks","sql"].map(k=>hit.server[k])].every(n=>Number.isFinite(n)&&n>=0),
      "Missing browser or server timing for "+route);
  }
  for(const call of trace.calls){
    if(call.trace) {
      assert.match(call.trace,/^[a-f0-9]{32}$/i);
      call.request=privateLinks.push(call.trace);
    }else if(call.route!=="version")throw Error("Missing response trace ID");
    delete call.trace;
  }
  const route=key=>trace.calls.find(v=>v.route===key);
  const board=route("publication"),series=route("series");
  assert.ok(series.start>=board.end && series.end<=trace.data && trace.data<=trace.plots);
  trace.phases={document:trace.document.end,firstFetch:Math.min(...trace.calls.map(c=>c.call)),
    publication:board.end,continuation:board.decoded-board.end,
    dispatch:series.call-board.decoded,queued:series.start-series.call,seriesStart:series.start,
    seriesDuration:series.end-series.start,afterResponse:trace.data-series.end,
    render:trace.plots-trace.data,data:trace.data,plots:trace.plots,
    longestGap:Math.max(0,...trace.gaps.map(([start,end])=>end-start))};
  return trace;
}

// Isolate repeated network and decode work. No paths leave the browser. The
// publication is consumed before series dispatch just as in the direct link.
export async function replayComponents(pages,rounds) {
  const result={};
  for(const kind of ["static","metadataAndSeries","series"]){
    const values=[];
    for(let i=0;i<=rounds;i++){
      const wave=await Promise.all(pages.map(page=>page.evaluate(async kind=>{
        const entries=performance.getEntriesByType("resource");
        const paths=[...new Set(entries.map(e=>e.name).filter(s=>new URL(s).origin===location.origin))];
        const api=paths.filter(s=>new URL(s).pathname.startsWith("/api/v1/"));
        const series=api.find(s=>new URL(s).pathname.endsWith("/series"));
        const board=api.find(s=>/\/dashboards\/[^/]+$/.test(new URL(s).pathname));
        if(!series||!board||api.length!==5)throw Error("Unexpected reference endpoints");
        const read=async url=>{
          const response=await fetch(url);
          if(!response.ok)throw Error("Component read failed");
          return response.json();
        };
        const started=performance.now();
        if(kind==="static"){
          const assets=paths.filter(s=>/\/app\.(css|js)$/.test(new URL(s).pathname));
          if(assets.length!==2)throw Error("Missing startup assets");
          assets.push(...paths.filter(s=>new URL(s).pathname==="/ui.js"));
          await Promise.all([location.origin+"/",...assets].map(async url=>{
            const r=await fetch(url);
            if(!r.ok||!(await r.arrayBuffer()).byteLength)throw Error("Missing asset");
          }));
        }else{
          const calls=kind==="series"?[read(series)]:api.filter(s=>s!==series)
            .map(s=>s===board?read(s).then(()=>read(series)):read(s));
          const results=await Promise.all(calls);
          if(!results.some(value=>Object.keys(value).length===8))throw Error("Incomplete widget response");
        }
        return Math.round(performance.now()-started);
      },kind)));
      if(i)values.push(...wave);
    }
    result[kind]={p95:p95(values),values};
  }
  return result;
}
