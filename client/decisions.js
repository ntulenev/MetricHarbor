import {html,render,date,field,select} from "./ui.js";
import {projectPath} from "./routes.js";
import {editionReferences,reportTitle,selectionText} from "./edition-data.js";
import {canFollow,capturedRow,pointText,queueQuery,memberName,ownerFilters,pageSize} from "./decision-data.js";
import {decisionForm} from "./decision-form.js";
import "./decisions.css";
/** @import {Context,Item,Api} from "./ui.js" */

/** @param {Context} ctx @param {string} [edition] */
export function followUps(ctx,edition){
  if(ctx.signal.aborted||!canFollow(ctx.project,ctx.me))return;
  const dialog=document.createElement("dialog");
  dialog.className="edition-dialog follow-ups";
  dialog.setAttribute("aria-label","Report follow-ups");
  const stop=new AbortController();
  const close=()=>dialog.close();
  ctx.signal.addEventListener("abort",close,{once:true});
  dialog.onclose=()=>{
    stop.abort();
    ctx.signal.removeEventListener("abort",close);
    dialog.remove();
  };
  document.body.append(dialog);
  /** @type {Api} */
  const api=(path,method,body,revision)=>ctx.api(path,method,body,revision,stop.signal);
  /** @type {Item[]} */
  let members=[];
  /** @type {Item} */
  let filters={closed:"false",edition:edition||""};
  let offset=0;
  /** @param {string} id */
  const member=id=>memberName(members,id);
  /** @param {string} title @param {any} content @param {boolean} [back] */
  function show(title,content,back=true){
    if(stop.signal.aborted)return;
    render(null,dialog);
    render(html`<div class="edition-head">
      <h2 tabindex="-1">${title}</h2><button @click=${close}>Close</button></div>
      <div class="follow-content">
        ${back?html`<div><button @click=${()=>load(queue)}>Back to follow-ups</button></div>`:""}
        <small>Private to project editors and administrators</small>
        ${content}
      </div>`,dialog);
    dialog.scrollTop=0;
    dialog.querySelector("h2")?.focus({preventScroll:true});
  }
  /** @param {()=>Promise<void>} fn */
  async function load(fn){
    if(dialog.hasAttribute("aria-busy")||stop.signal.aborted)return;
    dialog.setAttribute("aria-busy","true");
    const content=dialog.querySelector(".follow-content");
    content?.setAttribute("inert","");
    try{await fn();}
    catch(error){
      const code=/** @type {Item} */(error).status;
      const message=code===412?"Someone updated this decision. Reload to review the latest revision.":
        [401,403,404].includes(code)?"This report or follow-up is no longer available.":
        code===422?"The selected owner is no longer eligible. Reload to choose another member.":
        "Could not complete the request. Reload to check the latest state before trying again.";
      show("Follow-ups",html`<p role="alert">${message}</p>
        <div><button @click=${()=>{filters={closed:"false"};offset=0;void load(queue);}}>Reload</button></div>`,false);
    }finally{
      dialog.removeAttribute("aria-busy");
      content?.removeAttribute("inert");
      const notice=/** @type {HTMLElement|null} */(dialog.querySelector(".decision-retry"));
      if(notice)notice.focus();
      else dialog.querySelector("h2")?.focus({preventScroll:true});
    }
  }

  /** @param {number} delta */
  function move(delta){offset+=delta;void load(queue);}
  async function queue(){
    const [health,catalog,page]=await Promise.all([api("/workspace/health"),
      api("/editions/catalog?status=published&limit=200"),api(queueQuery(filters,offset))]);
    members=health.owners;
    const reports=/** @type {Item[]} */(catalog.items);
    if(offset&&!page.items.length){offset=0;return queue();}
    const short=editionReferences(reports);
    /** @param {Item} r */
    const label=r=>[reportTitle(r),r.from,r.previous?"Correction":"Original",short(r.id)].join(" · ");
    const options=reports.map(r=>[r.id,label(r)]);
    if(filters.edition&&!reports.some(r=>r.id===filters.edition)){
      options.push([filters.edition,"Edition unavailable"]);
    }
    const selected=reports.find(r=>r.id===filters.edition);
    /** @param {SubmitEvent} event */
    function apply(event){
      event.preventDefault();
      filters=Object.fromEntries(new FormData(/** @type {HTMLFormElement} */(event.currentTarget)));
      offset=0;
      void load(queue);
    }
    show("Report follow-ups",html`
      <form class="follow-filters" @submit=${apply} @input=${()=>{
        for(const control of dialog.querySelectorAll(".follow-record,.follow-pages button")){
          control.setAttribute("disabled","");
        }
        const status=dialog.querySelector(".follow-pending");
        if(status)status.textContent="Apply your filters to update these results.";
      }}>
        ${select("Report edition","edition",[["","All published editions"],...options],filters.edition)}
        ${select("Owner","owner",ownerFilters(members,filters.owner),filters.owner)}
        ${field("Due on or before","through",filters.through,"date",false)}
        ${select("Status","closed",[["false","Open"],["true","Closed"],["","All"]],filters.closed)}
        <div class="row"><button>Apply</button><button type="button" @click=${()=>{
          filters={closed:"false"};offset=0;void load(queue);
        }}>Reset</button></div>
      </form>
      <small role="status" class="follow-pending"></small>
      ${selected?html`<small class="follow-selection">Applied edition · ${label(selected)}</small>`:""}
      <div class="row"><strong role="status">${page.total} ${page.total===1?"follow-up":"follow-ups"}</strong>
        ${selected?html`<button class="primary follow-record" @click=${()=>load(()=>compose(selected.id))}>Record decision</button>`:
          html`<small>To record a decision, select a published edition and apply the filter.</small>`}</div>
      ${!page.total?html`<p class="empty">No follow-ups match these filters.</p>`:""}
      ${page.items.map((/** @type {Item} */ item)=>{
        const source=reports.find(r=>r.id===item.source.edition);
        return html`<article class="follow-item">
          <div><small>${source?label(source):"Report edition"}</small>
            <p>${item.note}</p>
            <span>${item.closed?"Closed":"Open"} · ${member(item.owner)}${item.due?" · Due "+item.due:""}</span>
          </div>
          <button @click=${()=>load(()=>review(item.id))}>Open reading</button>
        </article>`;
      })}
      ${offset||page.nextCursor!=null?html`<div class="row follow-pages">
        <button ?disabled=${!offset} @click=${()=>move(-pageSize)}>Previous</button>
        <span>${offset+1}–${offset+page.items.length} of ${page.total}</span>
        <button ?disabled=${page.nextCursor==null} @click=${()=>move(pageSize)}>Next</button></div>`:""}`,false);
  }

  /** @param {string} id */
  async function compose(id){
    const capture=await api("/editions/"+id);
    if(capture.status!=="published")throw {status:404};
    show("Record decision",decisionForm(capture,api,(body,stale)=>load(async()=>{
      let item;
      try{item=await api("/decisions","POST",body);}
      catch(error){
        if(body.issue&&/** @type {Item} */(error).status===412)return stale();
        throw error;
      }
      filters={closed:"false",edition:id};
      offset=0;
      await review(item.id);
    })));
  }

  /** @param {string} id @param {number} [cursor] */
  async function review(id,cursor=0){
    const path="/decisions/"+id;
    const [history,health]=await Promise.all([
      api(path+"/history?limit="+pageSize+"&cursor="+cursor),api("/workspace/health")]);
    members=health.owners;
    const item=cursor?await api(path):history.items[0];
    const capture=await api("/editions/"+item.source.edition);
    const row=capturedRow(capture,item.source);
    if(!row)throw {status:404};
    /** @param {Item} body */
    const change=body=>load(async()=>{
      await api(path,"PUT",body,item.revision);
      await review(id);
    });
    /** @param {SubmitEvent} event */
    function assign(event){
      event.preventDefault();
      const form=/** @type {HTMLFormElement} */(event.currentTarget);
      const data=new FormData(form);
      if(data.get("owner")===item.owner&&data.get("due")===item.due){
        const note=form.querySelector("small");
        if(note)note.textContent="Change the owner or due date before saving.";
        return;
      }
      void change({action:"assign",...Object.fromEntries(data)});
    }
    const {reading,point}=row;
    const active=members.some(m=>m.id===item.owner);
    show("Decision and reading",html`
      <section class="follow-reading">
        <strong>${reportTitle(capture)} · ${capture.previous?"Correction":"Original"}</strong>
        <small>Captured ${date(capture.capturedAt)} · ${capture.id}</small>
        ${capture.previous?html`<small>Correction of ${capture.previous}</small>`:""}
        <span>${reading.title} · ${reading.data.metricKey} v${reading.data.version}</span>
        <strong>${pointText(reading,point)}</strong>
        <small>Row ${item.source.point+1} · ${selectionText(capture)}</small>
      </section>
      <article class="follow-item"><div>
        <small>${item.closed?"Closed":"Open"} · ${member(item.owner)}${item.due?" · Due "+item.due:""}</small>
        <p>${item.note}</p>
        ${item.issue?html`<a href=${projectPath(ctx.project.slug,"health/inbox")}>
          Quality inbox · Issue ${item.issue.slice(0,8)}</a>`:""}
      </div><button @click=${()=>change({action:item.closed?"reopen":"close"})}>
        ${item.closed?"Reopen":"Close follow-up"}</button></article>
      ${item.closed?"":html`<form class="follow-assign" @submit=${assign}>
        <label>Owner<select name="owner" required>
          <option value="" ?selected=${!active} disabled>Choose an owner</option>
          ${members.map(m=>html`<option value=${m.id} ?selected=${item.owner===m.id}>${m.name}</option>`)}
        </select></label>
        ${field("Due date","due",item.due||"","date")}
        <div class="row"><button class="primary">${item.owner?"Update assignment":"Assign"}</button>
          ${item.owner?html`<button type="button" @click=${()=>change({action:"release"})}>Unassign</button>`:""}</div>
        <small role="status"></small>
      </form>`}
      <strong>History · ${history.total} revisions</strong>
      <ol class="follow-history">${history.items.map((/** @type {Item} */ r)=>html`
        <li><span>v${r.revision} · ${member(r.actor)} · ${r.action}
          ${r.action==="assign"?" · "+member(r.owner)+" · Due "+r.due:""}</span>
          <small>${date(r.updated)}</small></li>`)}</ol>
      ${cursor||history.nextCursor!=null?html`<div class="row">
        <button ?disabled=${!cursor} @click=${()=>load(()=>review(id,cursor-pageSize))}>Newer</button>
        <button ?disabled=${history.nextCursor==null} @click=${()=>load(()=>review(id,history.nextCursor))}>Older</button>
      </div>`:""}`);
  }
  show("Report follow-ups",html`<p role="status">Loading follow-ups…</p>`,false);
  dialog.showModal();
  void load(queue);
}
