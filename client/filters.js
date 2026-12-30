import {html,render} from "./ui.js";
/** @import {Item} from "./ui.js" */

/** @param {string|string[]} value */
export function asList(value){
  return Array.isArray(value)?value:value?[value]:[];
}

/** @param {string|string[]} value */
export function describe(value){
  const list=asList(value);
  return list.length>3?list.length+" selected":list.join(" or ");
}

/** @param {string} key @param {string} label @param {Item} period
 * @param {Set<string>} choices @param {(value:string[])=>void} apply @param {AbortSignal} signal */
export function filterControl(key,label,period,choices,apply,signal){
  const selected=asList(period[key]);
  const multiple=selected.length>1;
  /** @param {MouseEvent} e */
  function show(e){
    const button=/** @type {HTMLElement} */(e.currentTarget);
    const input=button.closest(".filter-control")?.querySelector("input");
    const values=new Set(multiple?selected:asList(input?.value||""));
    const options=new Set([...values,...choices]);
    const dialog=document.createElement("dialog");
    dialog.className="filter-choices";
    dialog.setAttribute("aria-label","Choose "+label);
    document.body.append(dialog);
    const close=()=>dialog.close();
    signal.addEventListener("abort",close,{once:true});
    dialog.addEventListener("close",()=>{
      signal.removeEventListener("abort",close);
      dialog.remove();
    },{once:true});
    let search="";
    const limit=50;
    function draw(){
      const term=search.toLowerCase();
      const available=[...options].filter(v=>v.toLowerCase().includes(term));
      const custom=search&&!choices.has(search)&&!values.has(search);
      render(html`<h2>${label}</h2>
        <label>Search or enter an exact value
          <input type="search" autofocus .value=${search}
            @input=${(/** @type {Event} */ event)=>{search=/** @type {HTMLInputElement} */(event.target).value;draw();}}>
        </label>
        <div class="row"><small role="status">${values.size} of ${limit} selected · ${available.length} ${available.length===1?"match":"matches"}</small>
          <button @click=${()=>{values.clear();draw();}}>Clear selection</button></div>
        <div class="choice-list">
          ${custom?html`<button ?disabled=${values.size>=limit} @click=${()=>{
            values.add(search);options.add(search);search="";draw();
          }}>Add “${search}”</button>`:""}
          ${available.slice(0,200).map(value=>html`<label>
            <input type="checkbox" .checked=${values.has(value)} ?disabled=${values.size>=limit&&!values.has(value)}
              @change=${()=>{if(values.has(value))values.delete(value);else values.add(value);draw();}}>
            ${value}</label>`)}
          ${available.length>200?html`<small>Showing 200 matches. Refine your search.</small>`:""}
          ${!available.length&&!search?html`<p>Enter a value to add it to this filter.</p>`:""}
        </div>
        <div class="row"><button class="primary" @click=${()=>{
          close();apply([...values]);
        }}>Apply selection</button><button @click=${close}>Cancel</button></div>`,dialog);
    }
    draw();
    dialog.showModal();
  }
  return html`<div class="filter-control">
    <label>${label}<input aria-label=${label} name=${key} .value=${describe(selected)}
      ?readonly=${multiple} @click=${(/** @type {MouseEvent} */ e)=>{if(multiple)show(e);}}></label>
    <button type="button" aria-label=${"Choose "+label+" values"} aria-haspopup="dialog"
      @click=${show}>Choose…</button>
    ${selected.length?html`<button type="button" aria-label=${"Clear "+label}
      @click=${()=>apply([])}>×</button>`:""}
  </div>`;
}
