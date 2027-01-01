import {names} from "./calculations.js";
import {html,render,select} from "./ui.js";
import {observedValues} from "./filter-values.js";
import {inclusive} from "./report-period.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {string} calculation */
export function calculationLabel(calculation){
  const labels=names;
  return labels[calculation]??calculation;
}

/** @param {string} from @param {string} to */
export function dateRange(from,to){
  if(!from||!to||to<=from)return "";
  const format=new Intl.DateTimeFormat("en",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
  return format.formatRange(new Date(from),new Date(inclusive(to)));
}

/** @param {Context} ctx @param {string} title @param {string} purpose @param {string} style */
export function metricDialog(ctx,title,purpose,style){
  const dialog=document.createElement("dialog");
  dialog.className="metric-dialog "+style;
  dialog.setAttribute("aria-label",title);
  const scope=new AbortController();
  const close=()=>dialog.close();
  ctx.signal.addEventListener("abort",close,{once:true});
  dialog.addEventListener("close",()=>{
    scope.abort();
    ctx.signal.removeEventListener("abort",close);
    dialog.remove();
  },{once:true});
  render(html`<div class="metric-heading">
    <div><small>${purpose}</small><h2>${title}</h2></div>
    <button type="button" @click=${close}>Close</button>
  </div>`,dialog);
  const body=document.createElement("div");
  body.className="metric-content";
  dialog.append(body);
  document.body.append(dialog);
  dialog.showModal();
  const signal=AbortSignal.any([ctx.signal,scope.signal]);
  /** @type {AbortController|undefined} */
  let request;
  function reset(){
    request?.abort();
    const out=body.querySelector("output");
    if(out){
      delete out.dataset.calculation;
      out.replaceChildren();
    }
  }
  /** @param {(signal:AbortSignal)=>Promise<void>} fn */
  function run(fn){
    reset();
    request=new AbortController();
    const current=AbortSignal.any([signal,request.signal]);
    const out=body.querySelector("output");
    if(!out)return;
    out.textContent="Calculating…";
    ctx.run(async()=>{
      try{
        await fn(current);
        if(!current.aborted&&dialog.open)out.dataset.calculation="complete";
      }
      catch(error){
        if(!current.aborted&&dialog.open){
          out.textContent=error instanceof Error?error.message:"Could not calculate. Check your selection and retry.";
          out.dataset.calculation="error";
        }
      }finally{
        if(!current.aborted&&dialog.open)out.scrollIntoView({block:"nearest"});
      }
    });
  }
  return {body,dialog,signal,reset,run};
}

/** @param {Item} metric @returns {Item[]} */
export function dimensions(metric){
  return (metric.dimensions||[]).map((/** @type {Item|string} */ field)=>typeof field==="string"?
    metric.schema?.fields?.find((/** @type {Item} */ f)=>f.key===field)??{key:field,name:field}:field);
}

/** @param {Item} metric @param {Item} range @param {string} field @param {string} value */
export function readingPath(metric,range,field,value){
  const query=new URLSearchParams({from:range.from,to:range.to,version:String(metric.version),interval:"total"});
  if(field){
    if(!dimensions(metric).some(f=>f.key===field)||!value)throw Error("Choose a filter value or select All values.");
    query.set("filter."+field,value);
  }
  return "/metrics/"+encodeURIComponent(metric.key)+"/values?"+query;
}

/** Build one optional filter from values observed in the selected version and period.
 * @param {Context} ctx @param {AbortSignal} signal */
export function valuePicker(ctx,signal){
  const root=document.createElement("div");
  root.className="metric-pair";
  /** @type {AbortController|undefined} */
  let pending;
  /** @param {Item} metric @param {Item} range @param {string} [saved] */
  function set(metric,range,saved=""){
    pending?.abort();
    const fields=dimensions(metric);
    const split=saved.indexOf("=");
    const key=split>0?saved.slice(0,split):"";
    const value=key?saved.slice(split+1):"";
    render(fields.length?html`
      <div @change=${(/** @type {Event} */ event)=>load(/** @type {HTMLSelectElement} */(event.target).value)}>
        ${select("Filter by","dimension",[["","All values"],...fields.map(f=>[f.key,f.name])],key)}
      </div>
      <div class="metric-options" aria-live="polite"></div>`:"",root);
    const input=root.querySelector("select");
    if(input)input.value=fields.some(f=>f.key===key)?key:"";
    if(input)load(input.value,value);
    /** @param {string} field @param {string} [current] */
    function load(field,current=""){
      pending?.abort();
      const slot=/** @type {HTMLElement} */(root.querySelector(".metric-options"));
      if(!field){render("",slot);return;}
      pending=new AbortController();
      const active=AbortSignal.any([signal,pending.signal]);
      render(html`<small>Loading values…</small>`,slot);
      ctx.run(async()=>{
        try{
          const values=await observedValues(ctx.api,{metric:metric.key,key:field,version:metric.version},
            range.from,range.to,active);
          if(active.aborted)return;
          const choices=[...new Set(values)].sort((a,b)=>a.localeCompare(b));
          render(choices.length?select("Value","filterValue",[["","Choose a value"],...choices],current):
            html`<small>No values in this period.</small>`,slot);
        }catch{
          if(!active.aborted)render(html`<label>Exact value<input name="filterValue" required></label>
            <small>Could not list values. Enter an exact match.</small>`,slot);
        }
      });
    }
  }
  return {root,set};
}
