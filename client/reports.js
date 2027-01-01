import {historyList} from "./edition-history.js";
import {canFollow} from "./decision-data.js";
import {followUps} from "./decisions.js";
import {html,render,date} from "./ui.js";
import {download} from "./csv.js";
import {captureProblems,captureQuery,reportRows,reportTitle,revisionQuery} from "./edition-data.js";
export {unapplied} from "./edition-data.js";
import {captureState,editionReferences,sameCapture,sameSource,selectionText} from "./edition-data.js";
import {appliedScope,captureHelp,usage} from "./edition-context.js";
import {dashboard as drawDashboard} from "./edition-dashboard.js";
import {changeSummary} from "./edition-summary.js";
import {reviewReadings} from "./edition-layout.js";
import {eligible,compatible,matchingReadings,suggestion,fixedDates,evidence} from "./edition-compare.js";
import {printReport} from "./edition-print.js";
import {reading} from "./edition-table.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Context} ctx @param {string} dashboard @param {string} page
 * @param {string} [editionId] @param {{revision:number,period:Item,page?:Item,name?:string,pending?:boolean,resolve?:(apply:boolean)=>void}} [source] @param {()=>void} [changed]
 * @param {{retained?:Item,closed:()=>void,viewed:(id:string)=>void}} [library] */
export async function openReports(ctx,dashboard,page,editionId,source,changed,library){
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
    if(!ctx.signal.aborted)library?.closed();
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
  /** @type {Element[]} */
  let locked=[];
  function unlock(){
    for(const element of locked)element.removeAttribute("disabled");
    locked=[];
  }
  /** @param {()=>Promise<void>} fn @param {string} [requested] */
  async function load(fn,requested){
    if(busy||controller.signal.aborted)return;
    busy=true;
    dialog.setAttribute("aria-busy","true");
    locked=Array.from(dialog.querySelectorAll("button:enabled, select:enabled, textarea:enabled"))
      .filter(el=>!el.closest(".edition-head"));
    for(const element of locked)element.setAttribute("disabled","");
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
      else if(dialog.querySelector(".edition-loading,.edition-retry")){
        frame("Unable to load reports",html`<p role="status">${message}</p>
          ${requested?html`<button class="edition-retry" @click=${()=>load(()=>detail(requested),requested)}>Retry report</button>
            <button @click=${()=>load(list)}>Page history</button>`:
            html`<button class="edition-retry" @click=${()=>load(list)}>Retry loading editions</button>`}`);
      }
      else {
        const warning=dialog.querySelector('[role="alert"]');
        if(warning){warning.textContent=message;warning.scrollIntoView({block:"nearest"});}
      }
    }finally{unlock();busy=false;dialog.removeAttribute("aria-busy");}
  }
  /** @param {string} title @param {unknown} content @param {string} [mode] */
  function frame(title,content,mode=""){
    if(controller.signal.aborted)return;
    unlock();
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
  const search={term:"",kind:""};
  const preference={charts:true};
  async function list(){
    const [items,capacity]=await Promise.all([
      /** @type {Promise<Item[]>} */(api(scope)),
      editor&&source?ctx.api("/reviews/capacity","GET",undefined,undefined,controller.signal):null
    ]);
    const problems=source?.page?captureProblems(source.page):[];
    library?.viewed("");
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
      ${items.length?historyList(items,search,editor,id=>load(()=>detail(id))):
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
    // Never leave an unavailable original visible alongside its correction.
    await detail(correction.id);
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
  // A legacy calculation can only be checked after the reader opens it.
  /** @type {Set<string>} */
  const incompatible=new Set();
  /** @param {string} id @param {string} [mode] @param {string[]} [trail] @param {Item} [retained]
   * @param {string} [reference] @param {boolean} [automatic] @returns {Promise<void>} */
  async function detail(id,mode="captured",trail=[],retained,reference,automatic=false){
    const path="/"+id;
    const captured=retained??await api(path);
    let changed=captured.currentPublication!==captured.publication;
    const compare=mode==="compare",prior=mode==="original",live=mode==="live";
    if(changed&&(live||compare))mode="captured";
    const current=(live||compare)&&!changed?await api(path+"?live=true"):null;
    if(current&&current.revision!==captured.revision)
      throw Error("The edition changed. Reopen it before comparing values.");
    const previous=prior?await original(captured):null;
    if(prior&&!previous||controller.signal.aborted)return;
    const selecting=mode==="editions"&&captured.status==="published";
    let baseline=null;
    if(selecting&&reference){
      try{baseline=await api("/"+reference);}
      catch(problem){if(/** @type {Item} */(problem).status!==404)throw problem;}
    }
    // Read membership and lifecycle metadata last, including on deep links.
    const history=/** @type {Item[]} */(await api(scope));
    const shortId=editionReferences(history);
    const index=history.findIndex(item=>item.id===id);
    /** @param {Item} item */
    const visible=item=>history.some(row=>row.id===item.id&&row.revision===item.revision&&
      row.status===item.status&&row.publication===item.publication&&
      Date.parse(row.capturedAt)===Date.parse(item.capturedAt));
    if(index<0||!visible(captured))throw {status:404};
    // Only the two comparison controls reuse a captured payload. A new
    // publication may change the legacy calculation metadata resolved by the server.
    const publication=history[index].currentPublication;
    if(retained&&publication!==captured.currentPublication)
      return detail(id,mode,trail,undefined,reference,automatic);
    changed=publication!==captured.publication;
    if(changed&&current){
      await detail(id,"captured",trail);
      return;
    }
    if(previous&&!visible(previous)){
      await detail(id,"captured",trail);
      return;
    }
    const comparisonSource=previous||(compare?current:null);
    if(comparisonSource&&!matchingReadings(captured,comparisonSource)){
      await detail(id,"captured",trail,captured);
      const warning=dialog.querySelector('[role="alert"]');
      if(warning){
        warning.textContent="The calculations differ or cannot be verified. Open each report separately to inspect its values.";
        warning.scrollIntoView({block:"nearest"});
      }
      return;
    }
    const corrections=history.filter(item=>item.previous===id&&item.status==="published");
    /** @param {Item} item */
    const key=item=>[id,captured.capturedAt,item.id,Date.parse(item.capturedAt)].join("/");
    const available=history.filter(item=>!incompatible.has(key(item)));
    const proposed=selecting?suggestion(captured,available):null;
    let notice="";
    if(reference){
      if(automatic&&proposed?.item?.id!==reference){
        notice="The previous period changed. Review the current options and choose a baseline.";
        baseline=null;
      }else if(!baseline||!visible(baseline)){
        notice="This baseline is no longer available. Choose another edition.";
        baseline=null;
      }else if(!compatible(captured,baseline)){
        incompatible.add(key(baseline));
        notice="This baseline uses different calculations. Choose another edition.";
        baseline=null;
      }
    }
    const choices=selecting?available.filter(item=>eligible(captured,item)&&!incompatible.has(key(item))):[];
    const hint=proposed?.item&&incompatible.has(key(proposed.item))?null:proposed;
    if(controller.signal.aborted)return;
    const fixed=baseline?fixedDates(captured,baseline):[];
    const edition=live&&current?current:captured;
    const draft=edition.status==="draft";
    const unavailable=captured.previous&&(captured.originalAvailable!==true||
      !history.some(item=>item.id===captured.previous&&item.status==="published"));
    const state=captureState(captured);
    const capturedLabel=draft?"Preview draft":state.label;
    const csvKind=current?"live":state.file;
    const label=selecting?"Compare editions":current&&live?"Live now":prior?"Original and correction":
      current&&compare?"Captured and live readings":capturedLabel;
    const offsets=positions.get(id)??new Map();
    positions.set(id,offsets);
    const scroll=dialog.scrollTop;
    const retainPosition=dialog.dataset.edition===id&&!selecting&&!reference;
    /** @param {string} choice @param {string} text @param {boolean} [disabled] */
    const tab=(choice,text,disabled=false)=>html`<button aria-pressed=${mode===choice} ?disabled=${disabled}
      @click=${()=>load(()=>detail(id,choice,trail,choice==="editions"?captured:undefined))}>${text}</button>`;
    const other=baseline||previous||(compare?current:null);
    const otherReadings=new Map(other?reviewReadings(other.readings).map(r=>[r.widget,r]):[]);
    /** @type {Map<string,(index:number)=>void>} */
    const targets=new Map();
    /** @type {ReturnType<typeof evidence>[]} */
    const comparisons=[];
    const tables=other?reviewReadings(edition.readings).map(row=>{
      const match=/** @type {Item|undefined} */(otherReadings.get(row.widget));
      if(!match)return reading(row,offsets);
      const entry=prior||selecting?evidence(match,row):evidence(row,match);
      comparisons.push(entry);
      return reading(row,offsets,match,prior,selecting,entry.rows,targets);
    }):null;
    const child=trail.at(-1);
    const display=document.createElement("div");
    display.className="edition-display";
    frame(reportTitle(edition),html`
      <div class="row edition-navigation">
        <button @click=${()=>load(list)}>All editions</button>
        ${index>0?html`<button @click=${()=>load(()=>detail(history[index-1].id))}>Newer edition</button>`:""}
        ${index>=0&&index+1<history.length?html`<button @click=${()=>load(()=>detail(history[index+1].id))}>Older edition</button>`:""}
        ${child?html`<button @click=${()=>load(()=>detail(child,"captured",trail.slice(0,-1)))}>
          Back to correction</button>`:""}
        <details class="edition-meta"><summary>Edition details</summary>
          <div>${edition.status} · Publication ${edition.publication} · Edition ${edition.id}</div>
          <div>Captured ${date(captured.capturedAt)} · Available until ${date(edition.expiresAt)}</div>
          ${edition.previous?html`<div>Correction of ${edition.previous}</div>`:""}
        </details>
      </div>
      <div class="edition-info">
        <strong>${edition.selection.from} to ${edition.selection.to} (exclusive)</strong>
        <span>${selectionText(edition)}</span>
        <small>${current?"Live readings retrieved "+date(current.capturedAt):"Captured "+date(captured.capturedAt)}
          ${previous?" · Original captured "+date(previous.capturedAt):""} · ${shortId(edition.id)}
          ${selecting?" · "+(captured.previous?"Correction":"Original")+" · "+(captured.incomplete?"Incomplete":"Complete"):""}</small>
      </div>
      <div class="row edition-tabs" role="group" aria-label="Edition view">
        ${tab("captured",capturedLabel)}
        ${tab("live","Live now",changed)}
        ${tab("compare","Compare with live",changed)}
        ${captured.status==="published"?tab("editions","Compare editions"):""}
        ${edition.previous?tab("original","Compare with original",!!unavailable):""}
        ${mode==="captured"&&captured.status==="published"&&canFollow(ctx.project,ctx.me)?
          html`<button @click=${()=>followUps(ctx,captured.id)}>Follow-ups</button>`:""}
      </div>
      ${corrections.length?html`<details class="edition-lineage">
        <summary>Published corrections (${corrections.length})</summary>
        ${corrections.map(item=>html`<div class="row">
          <span>${date(item.capturedAt)} · ${shortId(item.id)}</span>
          <button @click=${()=>load(()=>detail(item.id))}>Open correction</button>
        </div>`)}
      </details>`:""}
      ${selecting?html`<div class="edition-picker">
        ${notice?html`<p role="status">${notice}</p>`:""}
        ${hint&&!baseline?html`<div class="edition-suggestion">
          <div><strong>Previous period</strong><br>${hint.message}</div>
          ${hint.item?html`<button class="primary" @click=${()=>load(()=>detail(id,"editions",trail,captured,hint.item?.id,true))}>
            Use previous period</button>`:""}</div>`:""}
        ${choices.length?html`<label>Baseline edition
          <select @change=${(/** @type {Event} */ event)=>{
            const target=/** @type {HTMLSelectElement} */(event.currentTarget);
            const next=target.value;
            target.value=baseline?.id||"";
            load(()=>detail(id,"editions",trail,captured,next));
          }}>
            <option value="">Choose a published edition…</option>
            ${choices.map(item=>html`<option value=${item.id}>
              ${shortId(item.id)} · ${item.from} → ${item.to} · ${item.previous?"Correction":"Original"} · ${item.incomplete?"Incomplete":"Complete"} · ${date(item.capturedAt)}
            </option>`)}
          </select>
        </label>`:html`<p role="status">No compatible published editions are available for this selection.</p>`}
        ${baseline?html`<p><strong title=${baseline.id}>Baseline · ${shortId(baseline.id)}</strong> · ${baseline.selection.from} to ${baseline.selection.to} (exclusive) ·
          ${baseline.previous?"Correction":"Original"} · ${baseline.incomplete?"Incomplete":"Complete"} · Captured ${date(baseline.capturedAt)}.
          Matching filters · ${selectionText(captured)}.
          Changes show selected minus baseline. Periods align by calendar position.
          End dates are exclusive.</p>
          ${fixed.length?html`<p><strong>Same dates in both reports</strong> · ${fixed.join(", ")}.
            These widgets compare the same time range.</p>`:""}
          ${baseline.incomplete?html`<p><strong>Baseline incomplete.</strong> ${baseline.reason}</p>`:""}`:
          html`<p>Same publication and matching filters only. End dates are exclusive. Widget definitions are checked when you choose a baseline.</p>`}
      </div>`:""}
      ${changed?html`<p role="status">Publication changed. Live comparisons, approval and corrections are unavailable.
        Open the current page to prepare a new draft.</p>`:""}
      ${unavailable?html`<p role="status">The original edition expired or was withdrawn.
        ${draft?"Approval requires a new draft from the current page.":"You can still read this correction."}</p>`:""}
      ${captured.incomplete?html`<p><strong>Incomplete at capture.</strong>
        ${captured.reason||"Check for missing or stale data."}</p>`:""}
      ${current?.incomplete?html`<p><strong>Live readings are incomplete.</strong></p>`:""}
      ${previous?.incomplete?html`<p><strong>Original incomplete.</strong> ${previous.reason}</p>`:""}
      <div class="row edition-export">
        ${edition.previous&&!unavailable?html`<button @click=${()=>load(async()=>{
          const item=await original(edition);
          if(item)await detail(item.id,"captured",[...trail,id],item);
        })}>Open original edition</button>`:""}
        ${other||selecting?"":html`<button @click=${()=>load(async()=>{
          // Recheck the grant and publication before downloading the exact displayed data.
          // A live render has its own timestamp. Check its original capture and publication.
          const check=await api(path);
          if(!sameCapture(captured,check))throw {status:404};
          if(current&&check.currentPublication!==check.publication)throw {status:412};
          const kind=csvKind;
          if(!controller.signal.aborted)download("report-"+id+"-"+kind+".csv",reportRows(edition,!!current,captured));
        })}>Download ${csvKind.replace("-"," ")} CSV</button>`}
        ${!current&&(!selecting||baseline)?html`<button @click=${()=>load(async()=>{
          const [check,reference]=await Promise.all([api(path),other?api("/"+other.id):null]);
          if(!sameCapture(edition,check)||(other&&!sameCapture(other,reference)))throw {status:404};
          if((prior&&(!sameSource(check,reference)||!matchingReadings(check,reference)))||
            (baseline&&!compatible(check,reference)))
            throw Error("The edition changed. Reopen it before printing.");
          printReport(check,reference,view.signal);
        })}>Print / Save PDF</button>`:""}
      </div>
      ${comparisons.length?changeSummary(comparisons,(id,index)=>targets.get(id)?.(index)):""}
      ${tables||display}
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
    library?.viewed(id);
    const picker=/** @type {HTMLSelectElement|null} */(dialog.querySelector(".edition-picker select"));
    if(picker)picker.value=baseline?.id||"";
    if(!other&&!selecting)drawDashboard(display,edition.readings,ctx,view.signal,offsets,preference);
    if(selecting&&picker){
      const action=/** @type {HTMLElement|null} */(dialog.querySelector(".edition-suggestion button"))||picker;
      action.focus({preventScroll:true});
      action.scrollIntoView({block:"nearest"});
    }
    if(retainPosition){
      dialog.scrollTop=scroll;
      /** @type {HTMLButtonElement|null} */(dialog.querySelector(scroll?".edition-mode":"button[aria-pressed=true]"))?.focus({preventScroll:true});
    }
  }
  frame("Report editions",html`<p class="edition-loading" role="status">Loading editions…</p>`);
  dialog.showModal();
  await load(editionId?()=>detail(editionId,"captured",[],library?.retained):list,editionId);
}
