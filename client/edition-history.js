import {html,render,date,table} from "./ui.js";
import {reportContext} from "./edition-context.js";
import {captureState,editionReferences,reportTitle,reviewLabel,selectionText} from "./edition-data.js";
/** @import {Item} from "./ui.js" */

/** @param {Item[]} items @param {Item} state @param {boolean} editor @param {(id:string)=>void} open */
export function historyList(items,state,editor,open){
  const reference=editionReferences(items);
  const block=document.createElement("div");
  const results=document.createElement("div");
  results.className="edition-results";
  const options=["All editions","Corrections","Incomplete",...(editor?["Drafts","Published","Withdrawn"]:[])];
  const search=items.map(item=>[reportTitle(item),selectionText(item),item.from,item.to,item.id,item.previous]
    .filter(Boolean).join(" ").toLowerCase());
  function filter(){
    const term=state.term.trim().toLowerCase();
    const found=items.filter((item,i)=>search[i].includes(term)&&(
      !state.kind||state.kind==="All editions"||state.kind==="Corrections"&&item.previous||
      state.kind==="Incomplete"&&item.incomplete||state.kind==="Drafts"&&item.status==="draft"||
      state.kind==="Published"&&item.status==="published"||state.kind==="Withdrawn"&&item.status==="withdrawn"));
    render(html`<p role="status">${found.length} of ${items.length} editions · Newest first</p>
      ${found.length?table(["Report","Captured","Status",""],found.map(item=>[
        reportContext(item,reference),date(item.capturedAt),html`<strong>${item.status==="published"?"Published":captureState(item).label}</strong>
          ${item.incomplete?html`<small>Incomplete</small>`:""}<small>Expires ${date(item.expiresAt)}</small>`,
        html`<button aria-label=${reviewLabel(item)} @click=${()=>open(item.id)}>
          ${item.status==="draft"?"Preview draft":"Open report"}</button>`])):
        html`<p>No editions match. Reset the filters to see all available reports.</p>`}`,results);
  }
  render(html`<form class="row edition-filters" role="search" aria-label="Find editions"
    @submit=${(/** @type {Event} */ event)=>event.preventDefault()}
    @reset=${(/** @type {Event} */ event)=>{
      event.preventDefault();
      state.term="";state.kind="";
      const form=/** @type {HTMLFormElement} */(event.currentTarget);
      /** @type {HTMLInputElement} */(form.querySelector("input")).value="";
      /** @type {HTMLSelectElement} */(form.querySelector("select")).selectedIndex=0;
      filter();
    }}>
    <label>Find an edition<input type="search" placeholder="Period, filter, name or ID" .value=${state.term}
      @input=${(/** @type {Event} */ event)=>{state.term=/** @type {HTMLInputElement} */(event.target).value;filter();}}></label>
    <label>Show<select aria-label="Show" @change=${(/** @type {Event} */ event)=>{
      state.kind=/** @type {HTMLSelectElement} */(event.target).value;filter();
    }}>${options.map(name=>html`<option ?selected=${state.kind===name}>${name}</option>`)}</select></label>
    <button type="reset">Reset filters</button>
  </form>${results}`,block);
  filter();
  return block;
}
