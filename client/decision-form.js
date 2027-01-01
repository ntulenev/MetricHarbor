import {html,render,all} from "./ui.js";
import {hasGroups,reportTitle} from "./edition-data.js";
import {pointText} from "./decision-data.js";
/** @import {Item,Api} from "./ui.js" */

/** @param {Item} edition @param {Api} api @param {(body:Item,stale:()=>void)=>void} save */
export function decisionForm(edition,api,save){
  const widgets=/** @type {Item[]} */(edition.readings).filter(r=>r.data.points.length);
  if(!widgets.length)return html`<p role="status">There are no captured rows to annotate.</p>`;
  const rows=document.createElement("div"),issues=document.createElement("div");
  const saveButton=document.createElement("button");
  saveButton.className="primary";
  saveButton.textContent="Save decision";
  let reading=widgets[0],offset=0,request=0;
  const size=100;

  function chooseRows(){
    const points=/** @type {Item[]} */(reading.data.points);
    const grouped=hasGroups(reading);
    /** @param {number} delta */
    const step=delta=>{
      offset+=delta;
      chooseRows();
      rows.querySelector("select")?.focus();
    };
    render(html`<label>Captured row
      <select name="point" required>
        <option value="" selected disabled>Choose a row</option>
        ${points.slice(offset,offset+size).map((point,i)=>html`
          <option value=${offset+i}>${offset+i+1}. ${pointText(reading,point,grouped)}</option>`)}
      </select></label>
      ${points.length>size?html`<div class="row">
        <button type="button" ?disabled=${!offset} @click=${()=>step(-size)}>Previous rows</button>
        <small>${offset+1}–${Math.min(points.length,offset+size)} of ${points.length}</small>
        <button type="button" ?disabled=${offset+size>=points.length} @click=${()=>step(size)}>Next rows</button>
      </div>`:""}`,rows);
    const picker=rows.querySelector("select");
    const detail=document.createElement("small");
    detail.className="follow-selection";
    detail.setAttribute("aria-live","polite");
    rows.querySelector(".follow-selection")?.remove();
    rows.append(detail);
    if(picker){
      picker.value="";
      picker.onchange=()=>{detail.textContent=picker.selectedOptions[0]?.textContent?.trim()||"";};
    }
  }

  function offerLink(stale=false){
    request++;
    saveButton.disabled=false;
    render(html`${stale?html`<p role="alert" class="decision-retry" tabindex="-1">
      This issue has closed. Your decision has not been saved. Choose another issue or save without a link.
    </p>`:""}<button type="button" @click=${findIssues}>Link an existing quality issue</button>`,issues);
  }
  async function findIssues(){
    const ticket=++request;
    const current=()=>ticket===request&&issues.isConnected;
    saveButton.disabled=true;
    render(html`<p role="status">Finding active issues…</p>`,issues);
    try{
      const data=reading.data;
      const metric=await api("/metrics/"+encodeURIComponent(data.metricKey)+"?version="+data.version);
      if(!current())return;
      const active=await all(api,"/quality/issues?closed=false");
      if(!current())return;
      const matches=active.filter(issue=>issue.dataset===metric.schema.id);
      render(matches.length?html`<label>Active issue for this dataset
        <select name="issue"><option value="">No linked issue</option>
          ${matches.map(i=>html`<option value=${i.id}>
            ${i.evidence.window.start} · ${i.evidence.status} · ${i.id.slice(0,8)}
          </option>`)}
        </select></label><small>Work on delivery problems in the Quality inbox. Closing this follow-up leaves the issue unchanged.</small>`:
        html`<small>No active issues for this dataset.</small>`,issues);
    }catch{
      if(current())render(html`<div role="alert">Could not load issues.
        <button type="button" @click=${findIssues}>Retry</button></div>`,issues);
    }finally{
      if(current())saveButton.disabled=false;
    }
  }
  chooseRows();
  offerLink();
  /** @param {SubmitEvent} event */
  function submit(event){
    event.preventDefault();
    const data=new FormData(/** @type {HTMLFormElement} */(event.currentTarget));
    const note=String(data.get("note")).trim();
    if(saveButton.disabled||!note||!data.get("point"))return;
    save({edition:edition.id,widget:reading.widget,point:Number(data.get("point")),note,issue:data.get("issue")||null},
      ()=>offerLink(true));
  }
  return html`<form class="decision-form" @submit=${submit}>
    <strong>${reportTitle(edition)} · ${edition.previous?"Correction":"Original"}</strong>
    <label>Widget
      <select @change=${(/** @type {Event} */ event)=>{
        reading=widgets[Number(/** @type {HTMLSelectElement} */(event.target).value)];
        offset=0;
        chooseRows();
        offerLink();
      }}>${widgets.map((r,i)=>html`<option value=${i}>
        ${i+1}. ${r.title} · ${r.data.metricKey} v${r.data.version}
      </option>`)}</select></label>
    ${rows}
    <label>Decision
      <textarea name="note" rows="4" required maxlength="1000" placeholder="What did you decide and why?"
        @input=${(/** @type {Event} */ e)=>{
          const field=/** @type {HTMLTextAreaElement} */(e.target);
          field.setCustomValidity(field.value.trim()?"":"Enter a decision.");
        }}></textarea>
    </label>
    ${issues}
    <small>The decision and its history stay with this edition until it expires. Choose an owner and due date after saving.</small>
    <div>${saveButton}</div>
  </form>`;
}
