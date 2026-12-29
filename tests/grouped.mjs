import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {chromium} from "@playwright/test";
import {isolated} from "../build/isolated.mjs";
import {remoteOrigins} from "../build/capacity-host.mjs";
import {publishManifest} from "../build/publish-manifest.mjs";
import {dirname} from "node:path";
import {createHash} from "node:crypto";
import {browserProbe,clockOffset,linkRequests,replayComponents} from "../build/navigation-trace.mjs";

// Twenty sites, twelve regions and seven plots. A three-year selection exceeds one page response.
const seed=readFileSync('src/Persistence/Demo/setup.sql','utf8').replaceAll('\r','')
.replace(/with samples as \([\s\S]*?insert into observations/, "with samples as (select i, j, 8 hr, 'site-'||lpad(j::text,2,'0') category, 'region-'||(j%12)::text item, j+(i%5) qty from generate_series(0,1095) i cross join generate_series(1,20) j) insert into observations")
.replace("date '2028-02-16' + i","date '2026-01-01' + i")
.replace(/\(1, p.label \|\| ' delivered'[\s\S]*?\) as layout/, `(1,'Orders',volume_id,'kpi',0,0,6,3,'total',null,true),
(2,'Orders by site',volume_id,'line',0,3,6,6,'day',p.dimension,true),
(3,'Average by site',average_id,'bar',6,3,6,6,'day',p.dimension,true),
(4,'Revenue by site',secondary_id,'line',0,9,6,6,'day',p.dimension,true),
(5,'Orders by region',volume_id,'line',6,9,6,6,'day',p.detail,true),
(6,'Average by region',average_id,'bar',0,15,6,6,'day',p.detail,true),
(7,'Revenue by region',secondary_id,'line',6,15,6,6,'day',p.detail,true),
(8,'Daily orders',volume_id,'line',0,21,6,6,'day',null,true)) as layout`)
.replace("'$[0 to 4]'","'$[0 to 7]'").replace(/\),\n +\(2, gen_random_uuid\(\), p.tab.*?\n/,")\n")
.replace("'From', '2028-02-16', 'To', '2028-03-01'","'From', '2026-01-01', 'To', '2026-04-01'");

const readers=Number(process.env.HARBOR_GROUP_READERS||10);
assert.ok([10,25,50].includes(readers)||(readers===1 && process.env.HARBOR_TRACE==="1"));
const rounds=Number(process.env.HARBOR_GROUP_ROUNDS||6);
assert.ok(Number.isInteger(rounds)&&rounds>=1);
const trace=process.env.HARBOR_TRACE==="1";
const assetHash=process.env.HARBOR_ASSET_COMPARISON;
const output="src/Host.Tests/bin/TestRuns/grouped"+(trace?"-diagnostic":"");
mkdirSync(output,{recursive:true});

await isolated(async({origin,sql})=>{
  sql(seed);
  sql("analyze observations;analyze observation_days;");
  if(assetHash){
    assert.ok(trace && process.env.HARBOR_DLL);
    const manifest=publishManifest(dirname(process.env.HARBOR_DLL));
    assert.equal(manifest.sha256,assetHash);
    const files=["app.js","app.css","index.html","chart-engine.js"];
    if(manifest.files.some(f=>f.path==="wwwroot/ui.js"))files.push("ui.js");
    for(const file of files){
      const response=await fetch(origin+"/"+file);
      assert.equal(response.status,200);
      const digest=createHash("sha256").update(Buffer.from(await response.arrayBuffer())).digest("hex");
      assert.equal(digest,manifest.files.find(f=>f.path==="wwwroot/"+file).sha256);
    }
  }
  const endpoint=process.env.HARBOR_BROWSER_ENDPOINT;
  const address=process.env.HARBOR_BROWSER_ORIGIN;
  if(!!endpoint!==!!address)throw Error("Supply both the browser endpoint and its isolated origin.");
  const browser=endpoint?await chromium.connect(endpoint):await chromium.launch();
  try{
    const first=await browser.newPage();
    await first.goto(address||origin);
    for(const name of ["Sign in","reader","Online Store"])
      await first.getByRole("link",{name,exact:true}).click();
    const response=first.waitForResponse(r=>r.url().includes("/series?"));
    await first.getByRole("link",{name:"Sales overview",exact:true}).click();
    const series=Object.values(await (await response).json());
    assert.equal(series.length,8);
    const sites=series.filter(s=>s.points.length===90*20);
    assert.equal(sites.length,3);
    const orders=sites.find(s=>s.unit==="orders"&&s.precision===0);
    const sales=sites.find(s=>s.unit==="credits");
    for(const [metric,multiplier] of [[orders,()=>1],[sales,j=>32+5*j]]){
      const samples=new Map(metric.points.map(p=>[p.date+"/"+p.group,p.value]));
      for(let day=0;day<90;day++){
        const date=new Date(Date.UTC(2026,0,1+day)).toISOString().slice(0,10);
        for(let site=1;site<=20;site++)
          assert.equal(samples.get(date+"/site-"+String(site).padStart(2,"0")),(site+day%5)*multiplier(site));
      }
    }
    const ready=page=>page.waitForFunction(()=>performance.getEntriesByName("harbor-plots").length>0);
    await ready(first);
    const url=first.url();
    const storageState=await first.context().storageState();
    await first.close();
    const pages=await Promise.all(Array.from({length:readers},()=>browser.newPage({storageState})));
    await Promise.all(pages.map(async page=>{
      page.setDefaultTimeout(120000);
      await page.addInitScript(()=>{
        window.harborTasks=[];
        new PerformanceObserver(list=>{
          window.harborTasks.push(...list.getEntries().map(task=>Math.round(task.duration)));
        }).observe({type:"longtask",buffered:true});
      });
    }));
    const samples=[];
    const readsOnly=[];
    const links=[];
    const probes=trace?await Promise.all(pages.map(browserProbe)):[];
    const clock=trace?await clockOffset(pages[0]):undefined;
    for(let n=0;n<=rounds;n++){
      await Promise.all(pages.map(page=>page.goto("about:blank")));
      if(trace)await Promise.all(probes.map(p=>p.begin()));
      const wave=await Promise.all(pages.map(async page=>{
        await page.goto(url);
        await ready(page);
        const timing=await page.evaluate(()=>{
          const resources=performance.getEntriesByType("resource");
          const requests=resources.filter(e=>e.name.includes("/series?"));
          const publication=resources.find(e=>e.name.includes("/dashboards/")&&!e.name.includes("/pages/"));
          return {
            documentEnd:Math.round(performance.getEntriesByType("navigation")[0].responseEnd),
            scriptEnd:Math.round(resources.find(e=>e.name.includes("/app.js"))?.responseEnd),
            accountStart:Math.round(resources.find(e=>e.name.endsWith("/me"))?.startTime),
            publicationEnd:Math.round(publication?.responseEnd),
            data:Math.round(performance.getEntriesByName("harbor-data")[0].startTime),
            plots:Math.round(performance.getEntriesByName("harbor-plots")[0].startTime),
            requests:requests.length,bytes:requests[0]?.transferSize,charts:document.querySelectorAll(".plot svg").length,
            response:Math.round(requests[0]?.responseEnd),start:Math.round(requests[0]?.startTime),
            longTasks:window.harborTasks,
            series:Object.fromEntries(requests[0]?.serverTiming.map(t=>[t.name,t.description||t.duration])??[]),
            designer:resources.filter(e=>e.name.includes("/designer-grid.js")).length,
            engines:resources.filter(e=>e.name.includes("chart-engine.js")).length,
            total:document.querySelector(".kpi").innerText
          };
        });
        assert.equal(timing.requests,1);
        assert.equal(timing.engines,0);
        assert.equal(timing.designer,0);
        for(const key of ["documentEnd","scriptEnd","accountStart","publicationEnd","start","response","data","plots"])
          assert.ok(Number.isFinite(timing[key]),key);
        assert.equal(timing.charts,7);
        assert.equal(timing.total.trim().replace(/\s+/g," "),"22,500 orders");
        return timing;
      }));
      if(n && trace)await Promise.all(probes.map(async(probe,slot)=>{
        wave[slot].trace=linkRequests(await probe.finish(),links);
        wave[slot].slot=slot;
        wave[slot].wave=n;
      }));
      if(n)samples.push(...wave);
    }
    // Repeat the actual authorized series read on each warm page without navigation
    // or chart rendering. Include JSON decoding and keep the result out of the page gate.
    if(process.argv.includes("--profile-reads")){
      for(let n=0;n<=rounds;n++){
        const wave=await Promise.all(pages.map(page=>page.evaluate(async()=>{
          const url=performance.getEntriesByType("resource").find(e=>e.name.includes("/series?")).name;
          const start=performance.now();
          const response=await fetch(url);
          if(!response.ok)throw Error("Series request failed with "+response.status);
          const series=Object.values(await response.json());
          const elapsed=Math.round(performance.now()-start);
          const metric=series.find(s=>s.points.length===1&&s.unit==="orders");
          if(series.length!==8||metric?.points[0].value!==22500)throw Error("Wrong grouped result");
          const timing=performance.getEntriesByName(url).at(-1);
          return {elapsed,server:Object.fromEntries(timing.serverTiming.map(t=>[t.name,t.description||t.duration]))};
        })));
        if(n)readsOnly.push(...wave);
      }
    }
    const components=trace?await replayComponents(pages,rounds):undefined;
    if(trace)writeFileSync(output+"/private-links.json",JSON.stringify(links));
    const percentile=(key,fraction)=>samples.map(s=>s[key]).sort((a,b)=>a-b)[Math.ceil(samples.length*fraction)-1];
    const p95=key=>percentile(key,.95);
    const summary={readers,rounds,count:samples.length,
      dataP50:percentile("data",.50),dataP99:percentile("data",.99),
      plotsP50:percentile("plots",.50),plotsP99:percentile("plots",.99),
      dataP95:p95("data"),plotsP95:p95("plots"),
      requestStartP95:p95("start"),bytesP95:p95("bytes"),
      readsOnlyP95:readsOnly.length?readsOnly.map(v=>v.elapsed).sort((a,b)=>a-b)[Math.ceil(.95*readsOnly.length)-1]:null,
      responseEndP95:p95("response"),overBudget:samples.filter(s=>s.plots>2000).length,
      remote:!!endpoint,browser:browser.version()};
    const [page,...others]=pages;
    await Promise.all(others.map(other=>other.close()));
    await page.reload();
    await ready(page);
    const recovery=await page.evaluate(()=>({
      data:Math.round(performance.getEntriesByName("harbor-data")[0].startTime),
      plots:Math.round(performance.getEntriesByName("harbor-plots")[0].startTime)
    }));
    assert.equal((await page.locator(".kpi").innerText()).trim().replace(/\s+/g," "),"22,500 orders");
    console.log(summary,recovery);
    const reads=[];
    page.on("response",response=>{
      const url=new URL(response.url());
      if(url.pathname.endsWith("/series")||url.pathname.endsWith("/data"))
        reads.push([response.status(),url.searchParams.get("start"),url.searchParams.get("count")]);
    });
    await page.getByLabel("Until (exclusive)").fill("2029-01-01");
    await page.getByRole("button",{name:"Apply filters"}).click();
    await page.waitForFunction(()=>document.querySelector(".kpi")?.innerText.includes("273,960"));
    await ready(page);
    assert.equal(await page.locator(".plot svg").count(),7);
    assert.deepEqual(reads,[[422,null,null],[200,"0","4"],[200,"4","4"]]);
    console.log("Three years and 106,313 points",reads);
    writeFileSync(output+"/timings-"+readers+".json",JSON.stringify({assetHash,verified:true,diagnostic:trace,clock,components,summary,recovery,samples,readsOnly},null,2));
    if(readers===10 && (summary.dataP95>2000 || summary.plotsP95>2000)){
      if(assetHash)process.exitCode=2;
      else assert.fail("Grouped 90-day p95 exceeded 2 seconds");
    }
  }finally{await browser.close();}
},undefined,remoteOrigins(process.env));
