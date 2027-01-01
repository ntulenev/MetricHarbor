import {html,render,date,table} from "./ui.js";
import {download} from "./csv.js";
import {captureProblems,captureQuery,reportRows,reportTitle,reviewLabel,revisionQuery} from "./edition-data.js";
export {unapplied} from "./edition-data.js";
import {captureState,sameSource,selectionText} from "./edition-data.js";
import {appliedScope,captureHelp,reportContext,usage} from "./edition-context.js";
import {dashboard as drawDashboard} from "./edition-dashboard.js";
import {eligible,compatible} from "./edition-compare.js";
import {printReport} from "./edition-print.js";
import {reading} from "./edition-table.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Context} ctx @param {string} dashboard @param {string} page
 * @param {string} [editionId] @param {{revision:number,period:Item,page?:Item,name?:string,pending?:boolean,resolve?:(apply:boolean)=>void}} [source] @param {()=>void} [changed] */
export async function openReports(ctx,dashboard,page,editionId,source,changed){
  if(ctx.signal.aborted)return;
  const editor=["admin","editor"].includes(ctx.project.role)&&!ctx.project.archived;
  const dialog=document.createElement("dialog");
  dialog.className="edition-dialog";
  dialog.setAttribute("aria-label","Report editions");
  const controller=new AbortController();
  let view=new AbortController();
  controller.signal.addEventListener("abort",()=>view.abort(),{once:true});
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
        e.code==="report_capacity"?"Edition limit reached. Wait for an edition to expire before capturing another.":
        e.status===413?"The report is too large. Choose a smaller page or period.":
        e.code==="invalid_widget"?"This page includes unsupported widgets. Choose an aggregate summary page.":
        e.message||"Unable to load this report.";
      if([401,403,404].includes(e.status))frame("Report unavailable",html`
        <p>This edition may have expired, been withdrawn or become unavailable to your account.</p>
        <button @click=${()=>load(list)}>Back to editions</button>`);
      else {
        const warning=dialog.querySelector('[role="alert"]');
        if(warning){warning.textContent=message;warning.scrollIntoView({block:"nearest"});}
      }
    }finally{busy=false;dialog.removeAttribute("aria-busy");}
  }
  /** @param {string} title @param {unknown} content @param {string} [mode] */
  function frame(title,content,mode=""){
    if(controller.signal.aborted)return;
    view.abort();
    view=new AbortController();
    render(html`<div class="edition-head">
      <div><h2 tabindex="-1">${title}</h2>
      ${mode?html`<button class="edition-mode" title="Return to report controls"
        @click=${()=>{dialog.scrollTop=0;dialog.querySelector("h2")?.focus({preventScroll:true});}}>
        ${mode} ↑</button>`:""}</div><button @click=${close}>Close</button></div>
      <p role="alert"></p>${content}`,dialog);
    delete dialog.dataset.edition;
    dialog.scrollTop=0;
    dialog.querySelector("h2")?.focus({preventScroll:true});
  }
  async function list(){
    const [items,capacity]=await Promise.all([
      /** @type {Promise<Item[]>} */(api(scope)),
      editor&&source?ctx.api("/reviews/capacity","GET",undefined,undefined,controller.signal):null
    ]);
    const problems=source?.page?captureProblems(source.page):[];
    frame("Report editions",html`
      <p>Each edition preserves the readings at capture time. Published editions are visible to project members.</p>
      ${editor&&source?html`<div class="panel">
        <strong>${source.name} · ${source.page?.name}</strong>
        <p>${source.period.from} to ${source.period.to} (exclusive) · Publication ${source.revision}</p>
        ${appliedScope(source)}
        ${usage(capacity)}
        ${source.pending?html`<p role="status">There are unapplied changes. Apply or discard them, then reopen Report editions.</p>
          <div class="row"><button class="primary" @click=${()=>{close();source.resolve?.(true);}}>Apply filters</button>
          <button @click=${()=>{close();source.resolve?.(false);}}>Discard changes</button></div>`:
          problems.length?captureHelp(problems):html`
          <p>Capture all aggregate widgets with the applied filters, including other chart tabs.</p>
          <button class="primary" ?disabled=${capacity.used>=capacity.limit} @click=${()=>load(async()=>{
            const query=captureQuery(dashboard,page,source.revision,source.period);
            const created=await api("/"+captureId+"?"+query,"POST",{});
            captureId=crypto.randomUUID();
            await detail(created.id);
          })}>Prepare draft</button>`}</div>`:""}
      ${items.length?table(["Report","Captured","Status",""],items.map(item=>[
        reportContext(item),date(item.capturedAt),(item.status==="withdrawn"?captureState(item).label:item.status)+(item.incomplete?" · Incomplete":""),
        html`<button aria-label=${reviewLabel(item)} @click=${()=>load(()=>detail(item.id))}>
          ${item.status==="draft"?"Preview draft":"Open report"}</button>`])):
        html`<div class="empty" role="status"><p>No editions for this page yet.</p>
          <p>${editor&&source?"Prepare a draft above to save these readings.":"Published reports for this page will appear here."}</p></div>`}`);
  }

  /** @param {Item} correction */
  async function original(correction){
    try{
      const item=await api("/"+correction.previous);
      if(sameSource(correction,item))return item;
    }
    catch(problem){
      if(/** @type {Item} */(problem).status!==404)throw problem;
    }
    const warning=dialog.querySelector('[role="alert"]');
    if(warning){
      warning.textContent="The original edition expired or is no longer available. You can still read this correction.";
      warning.scrollIntoView({block:"nearest"});
    }
  }

  /** @type {Map<string,string>} */
  const notes=new Map();
  /** @type {Map<string,Map<string,number>>} */
  const positions=new Map();
  /** @param {string} id @param {string} [mode] @param {string[]} [trail] @param {Item} [retained] @param {string} [reference] */
  async function detail(id,mode="captured",trail=[],retained,reference){
    const path="/"+id;
    const captured=retained??await api(path);
    const changed=captured.currentPublication!==captured.publication;
    const compare=mode==="compare",prior=mode==="original",live=mode==="live";
    if(changed&&(live||compare))mode="captured";
    const current=(live||compare)&&!changed?await api(path+"?live=true"):null;
    if(current&&current.revision!==captured.revision)
      throw Error("The edition changed. Reopen it before comparing values.");
    const previous=prior?await original(captured):null;
    if(prior&&!previous||controller.signal.aborted)return;
    const selecting=mode==="editions"&&captured.status==="published";
    const choices=selecting?/** @type {Item[]} */(await api(scope)).filter(item=>eligible(captured,item)):[];
    const candidate=choices.find(item=>item.id===reference);
    const baseline=candidate?await api("/"+candidate.id):null;
    if(reference&&(!baseline||!compatible(captured,baseline)))
      throw Error("The comparison is unavailable. Reopen the editions and check the publication, metrics and filters.");
    if(controller.signal.aborted)return;
    const edition=live&&current?current:captured;
    const draft=edition.status==="draft";
    const unavailable=captured.previous&&captured.originalAvailable!==true;
    const state=captureState(captured);
    const capturedLabel=draft?"Preview draft":state.label;
    const csvKind=current?"live":state.file;
    const label=selecting?"Compare editions":current&&live?"Live now":prior?"Original and correction":
      current&&compare?"Captured and live readings":capturedLabel;
    const offsets=positions.get(id)??new Map();
    positions.set(id,offsets);
    const scroll=dialog.scrollTop;
    const retainPosition=dialog.dataset.edition===id;
    /** @param {string} choice @param {string} text @param {boolean} [disabled] */
    const tab=(choice,text,disabled=false)=>html`<button aria-pressed=${mode===choice} ?disabled=${disabled}
      @click=${()=>load(()=>detail(id,choice,trail))}>${text}</button>`;
    const other=baseline||previous||(compare?current:null);
    const otherReadings=new Map(other?.readings.map((/** @type {Item} */ r)=>[r.widget,r]));
    const child=trail.at(-1);
    const display=document.createElement("div");
    display.className="edition-display";
    frame(reportTitle(edition),html`
      <div class="row">
        <button @click=${()=>load(list)}>All editions</button>
        ${child?html`<button @click=${()=>load(()=>detail(child,"captured",trail.slice(0,-1)))}>
          Back to correction</button>`:""}
        ${tab("captured",capturedLabel)}
        ${tab("live","Live now",changed)}
        ${tab("compare","Compare with live",changed)}
        ${captured.status==="published"?tab("editions","Compare editions"):""}
        ${edition.previous?tab("original","Compare with original",!!unavailable):""}
      </div>
      <p><strong>${label}</strong> · ${edition.status} · Publication ${edition.publication}
        · Edition ${edition.id.slice(0,8)}</p>
      <p>${edition.selection.from} to ${edition.selection.to} (exclusive) · ${selectionText(edition)}</p>
      <p>Captured ${date(captured.capturedAt)} · Available until ${date(edition.expiresAt)}
        ${current?html`<br>Live readings retrieved ${date(current.capturedAt)}`:""}
        ${previous?html`<br>Original captured ${date(previous.capturedAt)}`:""}</p>
      ${selecting?html`<div class="edition-picker">
        ${choices.length?html`<label>Baseline edition
          <select @change=${(/** @type {Event} */ event)=>{
            const target=/** @type {HTMLSelectElement} */(event.currentTarget);
            const next=target.value;
            target.value=reference||"";
            load(()=>detail(id,"editions",trail,undefined,next));
          }}>
            <option value="">Choose a published edition…</option>
            ${choices.map(item=>html`<option value=${item.id} ?selected=${reference===item.id}>
              ${item.from} to ${item.to} (exclusive) · ${date(item.capturedAt)} · ${item.id.slice(0,8)}
            </option>`)}
          </select>
        </label>`:html`<p role="status">No other published edition uses this publication and selection of filters.</p>`}
        ${baseline?html`<p>Baseline ${baseline.id.slice(0,8)} → Selected ${id.slice(0,8)}.
          Changes use the selected value minus the baseline. Periods line up by calendar position
          within each range. Extra periods stay unpaired.</p>
          ${baseline.incomplete?html`<p><strong>Baseline incomplete.</strong> ${baseline.reason}</p>`:""}`:
          html`<p>Compare the same page, publication and filters across different reporting dates.</p>`}
      </div>`:""}
      ${changed?html`<p role="status">Publication changed. Live comparisons, approval and corrections are unavailable.
        Open the current page to prepare a new draft.</p>`:""}
      ${unavailable?html`<p role="status">The original edition expired or was withdrawn.
        ${draft?"Approval requires a new draft from the current page.":"You can still read this correction."}</p>`:""}
      ${captured.incomplete?html`<p><strong>Incomplete at capture.</strong>
        ${captured.reason||"Check for missing or stale data."}</p>`:""}
      ${current?.incomplete?html`<p><strong>Live readings are incomplete.</strong></p>`:""}
      ${previous?.incomplete?html`<p><strong>Original incomplete.</strong> ${previous.reason}</p>`:""}
      <div class="row">
        ${edition.previous&&!unavailable?html`<button @click=${()=>load(async()=>{
          const item=await original(edition);
          if(item)await detail(item.id,"captured",[...trail,id],item);
        })}>Open original edition</button>`:""}
        ${other||selecting?"":html`<button @click=${()=>load(async()=>{
          // Recheck the grant and publication before downloading the exact displayed data.
          const check=await api(path+(current?"?live=true":""));
          if(check.revision!==edition.revision)throw Error("The edition changed. Reopen it before downloading.");
          const kind=csvKind;
          if(!controller.signal.aborted)download("report-"+id+"-"+kind+".csv",reportRows(edition,!!current,captured));
        })}>Download ${csvKind.replace("-"," ")} CSV</button>`}
        ${!current&&(!selecting||baseline)?html`<button @click=${()=>load(async()=>{
          const [check,reference]=await Promise.all([api(path),other?api("/"+other.id):null]);
          if(check.revision!==edition.revision||reference?.revision!==other?.revision||
            (prior&&!sameSource(check,reference))||(baseline&&!compatible(check,reference)))
            throw Error("The edition changed. Reopen it before printing.");
          printReport(check,reference,view.signal);
        })}>Print / Save PDF</button>`:""}
      </div>
      ${other?edition.readings.map((/** @type {Item} */ row)=>reading(row,offsets,
        /** @type {Item|undefined} */(otherReadings.get(row.widget)),prior,selecting)):display}
      ${editor&&mode==="captured"&&!changed&&!unavailable&&edition.status==="draft"?html`<form class="panel work-form"
        @submit=${(/** @type {SubmitEvent} */ event)=>{
          event.preventDefault();
          const fields=new FormData(/** @type {HTMLFormElement} */(event.currentTarget));
          load(async()=>{
            try{
              await api("/"+id+"/publish","POST",{reason:fields.get("reason")},edition.revision);
            }catch(problem){
              if(!edition.previous||/** @type {Item} */(problem).status!==404)throw problem;
              await detail(id,"captured",trail);
              return;
            }
            modified=true;
            notes.delete(id);
            await detail(id,"captured",trail);
          });
        }}>
        ${edition.incomplete?html`<label>Explain missing or stale data to readers
          <textarea name="reason" maxlength="500" required .value=${notes.get(id)||""}
            @input=${(/** @type {Event} */ e)=>notes.set(id,/** @type {HTMLTextAreaElement} */(e.target).value)}></textarea></label>`:""}
        <button class="primary">Publish to project members</button>
      </form>`:""}
      ${editor&&mode==="captured"&&edition.status!=="withdrawn"?html`<div class="row">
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
      </div>`:""}`,label);
    dialog.dataset.edition=id;
    if(!other&&!selecting)drawDashboard(display,edition.readings,ctx,view.signal,offsets);
    if(retainPosition){
      dialog.scrollTop=scroll;
      /** @type {HTMLButtonElement|null} */(dialog.querySelector(scroll?".edition-mode":"button[aria-pressed=true]"))?.focus({preventScroll:true});
    }
  }
  frame("Report editions",html`<p role="status">Loading editions…</p>`);
  dialog.showModal();
  await load(editionId?()=>detail(editionId):list);
}
