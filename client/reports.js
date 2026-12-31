import {html,render,date,table} from "./ui.js";
import {download} from "./csv.js";
import {captureQuery,reportRows,revisionQuery} from "./edition-data.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Item} data */
function filters(data){
  return Object.entries({...data.filters,...data.anyOf})
    .map(([key,value])=>key+" = "+(Array.isArray(value)?value.join(" or "):value)).join(" · ");
}

/** @param {Item} row */
function reading({title,data}){
  const limit=100;
  const target=document.createElement("section");
  target.className="edition-reading";
  let offset=0;
  /** @param {number} start */
  function show(start){
    offset=start;
    render(html`<h3>${title} <small>${data.metricKey} v${data.version}</small></h3>
      <p>${data.from} to ${data.to} (exclusive) · ${data.timeZone} · ${data.interval}
        ${filters(data)?html`<br>${filters(data)}`:""}</p>
      <small>Last delivery ${date(data.lastImportedAt)} ${data.stale?"· Stale":""}</small>
      ${data.points.length?table(["Period","Group","Exact value","Unit"],
        data.points.slice(offset,offset+limit).map((/** @type {Item} */ p)=>
          [p.date||"Total",p.group??"All",p.exactValue??"—",data.unit])):
        html`<p>${data.emptyIntersection?"Filters do not overlap.":"No measurements in this period."}</p>`}
      ${data.points.length>limit?html`<div class="row">
        <button ?disabled=${!offset} @click=${()=>show(offset-limit)}>Previous</button>
        <span aria-live="polite">${offset+1}–${Math.min(data.points.length,offset+limit)} of ${data.points.length}</span>
        <button ?disabled=${offset+limit>=data.points.length} @click=${()=>show(offset+limit)}>Next</button>
      </div>`:""}`,target);
  }
  show(0);
  return target;
}

/** @param {Context} ctx @param {string} dashboard @param {string} page
 * @param {string} [editionId] @param {{revision:number,period:Item}} [source] @param {()=>void} [changed] */
export async function openReports(ctx,dashboard,page,editionId,source,changed){
  if(ctx.signal.aborted)return;
  const editor=["admin","editor"].includes(ctx.project.role)&&!ctx.project.archived;
  const dialog=document.createElement("dialog");
  dialog.className="edition-dialog";
  dialog.setAttribute("aria-label","Report editions");
  const controller=new AbortController();
  let modified=false;
  const close=()=>dialog.close();
  dialog.onclose=()=>{
    controller.abort();
    ctx.signal.removeEventListener("abort",close);
    dialog.remove();
    if(modified&&!ctx.signal.aborted)changed?.();
  };
  ctx.signal.addEventListener("abort",close,{once:true});
  document.body.append(dialog);
  const scope="?"+new URLSearchParams({dashboard,page});
  let captureId=crypto.randomUUID();
  /** @type {Map<string,string>} */
  const revisions=new Map();
  /** @param {string} path @param {string} [method] @param {Item} [input] @param {number} [revision] */
  const api=(path,method="GET",input,revision)=>
    ctx.api("/editions"+path,method,input,revision,controller.signal);
  let busy=false;
  /** @param {()=>Promise<void>} fn */
  async function load(fn){
    if(busy||controller.signal.aborted)return;
    busy=true;
    dialog.setAttribute("aria-busy","true");
    const error=dialog.querySelector('[role="alert"]');
    if(error)error.textContent="";
    try{await fn();}
    catch(problem){
      if(controller.signal.aborted)return;
      const e=/** @type {Item} */(problem);
      const message=e.status===412?"The dashboard or edition changed. Reopen it before continuing.":
        e.status===413?"The report is too large. Choose a smaller page or period.":
        e.code==="invalid_widget"?"This page includes unsupported widgets. Choose an aggregate summary page.":
        e.message||"Unable to load this report.";
      if([401,403,404].includes(e.status))frame("Report unavailable",html`<p>Access or availability changed.</p>`);
      else {
        const warning=dialog.querySelector('[role="alert"]');
        if(warning){warning.textContent=message;warning.scrollIntoView({block:"nearest"});}
      }
    }finally{busy=false;dialog.removeAttribute("aria-busy");}
  }
  /** @param {string} title @param {unknown} content */
  function frame(title,content){
    if(controller.signal.aborted)return;
    render(html`<div class="row"><h2 tabindex="-1">${title}</h2><button @click=${close}>Close</button></div>
      <p role="alert"></p>${content}`,dialog);
    dialog.scrollTop=0;
    dialog.querySelector("h2")?.focus({preventScroll:true});
  }
  async function list(){
    const items=/** @type {Item[]} */(await api(scope));
    frame("Report editions",html`
      <p>Each edition preserves the readings at capture time. Published editions are visible to project members.</p>
      ${editor&&source?html`<div class="panel">
        <strong>Current page · ${source.period.from} to ${source.period.to} (exclusive)</strong>
        <p>Capture all supported aggregate widgets with the applied filters, including other chart tabs.</p>
        <button class="primary" @click=${()=>load(async()=>{
          const query=captureQuery(dashboard,page,source.revision,source.period);
          const created=await api("/"+captureId+"?"+query,"POST",{});
          captureId=crypto.randomUUID();
          await detail(created.id);
        })}>Prepare draft</button></div>`:""}
      ${items.length?table(["Page","Captured","Status",""],items.map(item=>[
        item.title,date(item.capturedAt),item.status+(item.incomplete?" · Incomplete":""),
        html`<button aria-label=${"Open "+item.title+" "+date(item.capturedAt)}
          @click=${()=>load(()=>detail(item.id))}>Review</button>`])):
        html`<p class="empty">No editions for this page yet.</p>`}`);
  }
  /** @param {string} id @param {boolean} [live] */
  async function detail(id,live=false){
    const path="/"+id+(live?"?live=true":"");
    const edition=await api(path);
    const changed=source&&source.revision!==edition.publication;
    frame(edition.title,html`
      <div class="row">
        <button @click=${()=>load(list)}>All editions</button>
        <button aria-pressed=${!live} @click=${()=>load(()=>detail(id))}>As reviewed</button>
        <button aria-pressed=${live} ?disabled=${changed}
          @click=${()=>load(()=>detail(id,true))}>Live now</button>
        <button @click=${()=>load(async()=>{
          // Recheck the grant and the publication before downloading the exact displayed data.
          await api(path);
          if(!controller.signal.aborted)download("report-"+id+(live?"-live":"-reviewed")+".csv",reportRows(edition,live));
        })}>Download ${live?"live":"reviewed"} CSV</button>
      </div>
      <p><strong>${live?"Live now":"As reviewed"}</strong> · ${date(edition.capturedAt)}
        · ${edition.status} · Publication ${edition.publication}</p>
      <small>Available until ${date(edition.expiresAt)}</small>
      ${edition.previous?html`<p><button @click=${()=>load(()=>detail(edition.previous))}>
        Open original edition</button></p>`:""}
      ${changed?html`<p role="status">Publication changed. Review the current definition before comparing values.</p>`:""}
      ${edition.incomplete?html`<p><strong>Incomplete.</strong> Check for missing or stale data.
        ${live?"":edition.reason||""}</p>`:""}
      ${edition.readings.map(reading)}
      ${editor&&!live&&!changed&&edition.status==="draft"?html`<form class="panel work-form"
        @submit=${(/** @type {SubmitEvent} */ event)=>{
          event.preventDefault();
          const fields=new FormData(/** @type {HTMLFormElement} */(event.currentTarget));
          load(async()=>{
            await api("/"+id+"/publish","POST",{reason:fields.get("reason")},edition.revision);
        modified=true;
            await detail(id);
          });
        }}>
        ${edition.incomplete?html`<label>Explain missing or stale data to readers
          <textarea name="reason" maxlength="500" required></textarea></label>`:""}
        <button class="primary">Publish to project members</button>
      </form>`:""}
      ${editor&&!live&&edition.status!=="withdrawn"?html`<div class="row">
        ${edition.status==="published"&&!changed?html`<button @click=${()=>load(async()=>{
          const next=revisions.get(id)||crypto.randomUUID();
          revisions.set(id,next);
          const created=await api("/"+next+"?"+revisionQuery(edition),"POST",{});
          revisions.delete(id);
          await detail(created.id);
        })}>Prepare corrected edition</button>`:""}
        <button @click=${()=>load(async()=>{
          if(!confirm("Withdraw this edition? Readers will lose access immediately."))return;
          await api("/"+id+"/withdraw","POST",{},edition.revision);
        modified=true;
          await list();
        })}>Withdraw edition</button>
      </div>`:""}`);
  }
  frame("Report editions",html`<p role="status">Loading editions…</p>`);
  dialog.showModal();
  await load(editionId?()=>detail(editionId):list);
}
