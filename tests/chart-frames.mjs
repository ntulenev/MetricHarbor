// Run separately from qualification. These probes instrument layout and text measurement.
import assert from "node:assert/strict";
import {mkdirSync, writeFileSync} from "node:fs";
import {chromium} from "@playwright/test";
import {isolated} from "../build/isolated.mjs";
import {browserProbe} from "../build/navigation-trace.mjs";
import {publishManifest} from "../build/publish-manifest.mjs";
import {dirname} from "node:path";
import {chartSeed} from "./chart-fixtures.mjs";

const label=process.env.HARBOR_FRAME_LABEL;
assert.match(label??"",/^[a-z0-9-]{1,48}$/);
const output="src/Host.Tests/bin/TestRuns/frames-"+label;
mkdirSync(output,{recursive:true});
const manifest=publishManifest(dirname(process.env.HARBOR_DLL));
const result={sha256:manifest.sha256,profiles:{}};

function measureChart(){
  const profile=window.frameStats={reads:0,measurements:0,geometryMs:0,textMs:0};
  const started=()=>performance.getEntriesByName("harbor-data").length>0 &&
    !performance.getEntriesByName("harbor-plots").length;
  for(const name of ["clientWidth","clientHeight"]){
    const original=Object.getOwnPropertyDescriptor(Element.prototype,name);
    Object.defineProperty(Element.prototype,name,{...original,get(){
      if(!started())return original.get.call(this);
      const start=performance.now();
      profile.firstRead??=start;
      const value=original.get.call(this);
      profile.reads++;
      profile.geometryMs+=performance.now()-start;
      return value;
    }});
  }
  const measure=CanvasRenderingContext2D.prototype.measureText;
  CanvasRenderingContext2D.prototype.measureText=function(value){
    if(!started())return measure.call(this,value);
    const start=performance.now();
    const text=measure.call(this,value);
    profile.measurements++;
    profile.textMs+=performance.now()-start;
    return text;
  };
  const observer=new MutationObserver(()=>{
    if(!started())return;
    if(document.querySelectorAll(".plot svg").length===7){
      profile.drawn=performance.now();
      observer.disconnect();
    }
  });
  observer.observe(document,{subtree:true,childList:true});
}

const median=values=>values.toSorted((a,b)=>a-b)[Math.floor(values.length/2)];
const browser=await chromium.launch();
try{
  for(const kind of ["ordinary","grouped","categories"]){
    await isolated(async({origin,sql})=>{
      sql(chartSeed(kind));
      sql("analyze observations;analyze observation_days;");
      const page=await browser.newPage({viewport:{width:1440,height:960},locale:"en-US"});
      await page.goto(origin);
      for(const name of ["Sign in","reader","Online Store","Sales overview"])
        await page.getByRole("link",{name,exact:true}).click();
      const ready=()=>page.waitForFunction(()=>performance.getEntriesByName("harbor-plots").length);
      await ready();
      const url=page.url();
      const probe=await browserProbe(page);
      await page.addInitScript(measureChart);
      const samples=[];
      for(let n=0;n<=9;n++){
        await page.goto("about:blank");
        await probe.begin();
        await page.goto(url);
        await ready();
        const trace=await probe.finish();
        const p=await page.evaluate(()=>({...window.frameStats,
          plots:document.querySelectorAll(".plot svg").length,
          timelines:document.querySelectorAll(".plot svg.timeline").length,
          tables:document.querySelectorAll(".widget-body details .values table").length,
          total:document.querySelector(".kpi").innerText.replace(/\s+/g," ").trim()}));
        assert.equal(p.total,"22,500 orders");
        assert.equal(p.plots,7);
        assert.equal(p.timelines,kind==="categories"?0:7);
        assert.equal(p.tables,0);
        const series=trace.calls.filter(x=>x.route==="series");
        assert.equal(series.length,1);
        const [request]=series;
        const latest=Math.max(...trace.calls.filter(r=>!["series","version"].includes(r.route)).map(r=>r.decoded));
        const values={responseMs:request.end,decodeMs:request.decoded-request.decode,
          metadataAfterResponseMs:Math.max(0,latest-request.end),
          subscribersMs:trace.data-request.decoded,prepareToReadMs:p.firstRead-trace.data,
          readToSvgMs:p.drawn-p.firstRead,frameWaitMs:trace.plots-p.drawn,
          postResponseMs:trace.plots-request.end,plotsMs:trace.plots,geometryReads:p.reads,
          geometryMs:p.geometryMs,textMeasurements:p.measurements,textMs:p.textMs,
          layoutCount:trace.work.LayoutCount,layoutMs:trace.work.LayoutDuration,
          styleCount:trace.work.RecalcStyleCount,styleMs:trace.work.RecalcStyleDuration,
          scriptMs:trace.work.ScriptDuration};
        assert.ok(Object.values(values).every(Number.isFinite));
        if(n)samples.push(values);
      }
      await page.close();
      const medians=Object.fromEntries(Object.keys(samples[0]).map(k=>[k,median(samples.map(s=>s[k]))]));
      result.profiles[kind]={medians,samples};
      console.log(kind,medians);
      writeFileSync(output+"/summary.json",JSON.stringify(result,null,2));
    });
  }
}finally{await browser.close();}
