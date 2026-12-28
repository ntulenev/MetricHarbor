import {html,render} from "./ui.js";

/** Only render one page, even when the response contains thousands of distinct groups.
 * @param {HTMLElement} element
 * @param {string[]} names
 * @param {string[]} initial
 * @param {number} limit
 * @param {(names:string[])=>void} apply */
export function chooseGroups(element,names,initial,limit,apply){
  const selected=new Set(initial);
  const pageSize=8;
  let matches=names;
  let start=0;
  function refresh(){
    const end=Math.min(start+pageSize,matches.length);
    const full=selected.size===limit;
    render(html`
      <label>Find groups
        <input type="search" @input=${(/** @type {Event} */ event)=>{
          const term=/** @type {HTMLInputElement} */(event.currentTarget).value.trim().toLowerCase();
          matches=term?names.filter(name=>name.toLowerCase().includes(term)):names;
          start=0;
          refresh();
        }}>
      </label>
      <p role="status">${selected.size} of ${limit} selected${full?" · Remove one to add another.":""}</p>
      <div class="picked">${[...selected].map(name=>html`
        <button aria-label=${"Remove "+name} @click=${()=>{selected.delete(name);refresh();}}>${name} ×</button>
      `)}</div>
      <div class="group-results">
        ${matches.slice(start,end).map(name=>html`
          <label><input type="checkbox" .checked=${selected.has(name)}
            ?disabled=${full&&!selected.has(name)}
            @change=${()=>{
              if(selected.has(name))selected.delete(name);
              else if(!full)selected.add(name);
              refresh();
            }}>${name}</label>
        `)}
      </div>
      <div class="row">
        <button ?disabled=${!start} @click=${()=>{start-=pageSize;refresh();}}>Previous</button>
        <span aria-live="polite">${end?(start+1)+"–"+end+" of "+matches.length:"No matches"}</span>
        <button ?disabled=${end===matches.length} @click=${()=>{start=end;refresh();}}>Next</button>
      </div>
      <button class="primary" ?disabled=${selected.size<2}
        @click=${()=>apply([...selected])}>Compare selected</button>
    `,element);
  }
  refresh();
}
