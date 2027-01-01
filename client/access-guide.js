import {html,field,select,all,render} from "./ui.js";
import {accessQuery,scopedGrants} from "./access-query.js";
import {filterControl} from "./filters.js";
import {dimensions,metricDialog} from "./metric-dialog.js";
import {samplePeriod} from "./metric-draft.js";
import {format} from "./series.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Context} ctx */
export async function accessGuide(ctx){
  const {body,dialog,signal,reset,run}=metricDialog(ctx,"Check service access","Integrations","access-guide");
  const {api}=ctx;
  let generation=0;
  render(html`<p role="status">Finding published metrics…</p>`,body);
  try{
    const [catalog,grants,health]=await Promise.all([all(api,"/metric-discovery"),all(api,"/integrations"),
      api("/workspace/health","GET",undefined,undefined,signal)]);
    if(signal.aborted)return;
    const published=catalog.filter(m=>m.publications.length);
    if(!published.length){
      render(html`<p>Publish a dashboard with a metric before comparing reader results.</p>`,body);
      return;
    }
    render(html`<div @change=${(/** @type {Event} */ event)=>{
        const selection=/** @type {HTMLSelectElement} */(event.target);
        void choose(published[Number(selection.value)]);
      }}>${select("Published metric","metric",published.map((m,i)=>
        [String(i),m.name+" · v"+m.version+" · "+m.unit+" · "+m.key]))}</div>
      <div class="access-check"></div>`,body);
    const panel=/** @type {HTMLElement} */(body.querySelector(".access-check"));
    /** @param {Item} entry */
    async function choose(entry){
      const ticket=++generation;
      reset();
      render(html`<p role="status">Checking dataset scope…</p>`,panel);
      try{
        const metric=await api("/metrics/"+encodeURIComponent(entry.key)+"?version="+entry.version,
          "GET",undefined,undefined,signal);
        if(signal.aborted||generation!==ticket)return;
        const dataset=metric.schema;
        const coverage=health.datasets.find((/** @type {Item} */ d)=>d.id===dataset.id);
        const initial=samplePeriod(coverage?.last,dataset.timeZone);
        const [readers,writers]=scopedGrants(grants,dataset.id);
        /** @type {Map<string,string[]>} */
        const pending=new Map();
        /** @param {Event} event */
        function calculate(event){
          event.preventDefault();
          const form=/** @type {HTMLFormElement} */(event.currentTarget);
          run(async current=>{
            const {path,rest,tool}=accessQuery(ctx.project.id,metric,Object.fromEntries(new FormData(form)),pending);
            const series=await api(path,"GET",undefined,undefined,current);
            if(current.aborted||!dialog.open)return;
            if(series.metricKey!==metric.key||series.version!==metric.version)
              throw Error("The metric changed. Reopen this check.");
            const point=series.points[0];
            const expected=point&&!point.gap?format(point.exactValue??point.value,series.precision)+" "+series.unit:
              "No observations";
            const result=document.createElement("div");
            form.querySelector("output")?.replaceChildren(result);
            render(html`<strong>Portal result · ${expected}</strong>
              <p>v${series.version} · ${series.timeZone}${series.stale?" · Stale":""}</p>
              <p>Run both requests with the reader identity. Use a separate bearer token for each audience.
                Compare the value, unit, version and filters with this result.</p>
              <h3>REST · GET</h3><pre>${location.origin+rest}</pre>
              <h3>Client MCP · ${location.origin}/mcp/client</h3><pre>${JSON.stringify(tool,null,2)}</pre>
              <h3>Check ingestion separately</h3>
              <p>Use the writer at /mcp/admin to call get_dataset_schema for this project and dataset.
                A reader must be refused ingestion. In a disposable project, revoke the test writer,
                repeat its request and check the reader still returns the same result.</p>`,result);
          });
        }
        render(html`<h3>1. Review separate grants</h3>
          <p>${dataset.name} · ${dataset.timeZone} · ${metric.aggregation}</p>
          <p>Viewer · ${readers.join(", ")||"No active grant"}<br>
            Data writer · ${writers.join(", ")||"No active grant"}</p>
          <p>Use distinct service subjects. Close this check to grant or revoke access.</p>
          <details><summary>Ingestion identifiers</summary>
            <p>Project · <code>${ctx.project.id}</code></p><p>Dataset · <code>${dataset.id}</code></p>
          </details>
          <h3>2. Prepare matching requests</h3>
          <p>This uses your portal session. Verify service tokens separately in your own clients.</p>
          <form @submit=${calculate} @input=${reset} @change=${reset}>
            <div class="metric-pair">
              ${field("From","from",initial.from,"date")}
              ${field("Until (exclusive)","to",initial.to,"date")}
            </div>
            <div class="metric-pair">${dimensions(metric).map(f=>filterControl("filter."+f.key,{
              prefix:"access-",label:f.name,ids:[f.key],choices:new Set(f.allowed||[]),enumerated:!!f.allowed?.length,
              sources:[{metric:metric.key,version:metric.version,key:f.key}]
            },{},api,pending,signal))}</div>
            <button class="primary">Calculate and show requests</button>
            <output aria-live="polite"></output>
          </form>`,panel);
      }catch{
        if(!signal.aborted&&ticket===generation)
          render(html`<p role="alert">This metric is unavailable. Reopen the check to refresh publication data.</p>`,panel);
      }
    }
    await choose(published[0]);
  }catch{
    if(!signal.aborted)render(html`<p role="alert">Unable to load service access. Close and retry.</p>`,body);
  }
}