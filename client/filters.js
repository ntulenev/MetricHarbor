import {html,render} from "./ui.js";
import {nothing} from "lit-html";
import {ref} from "lit-html/directives/ref.js";
import {live} from "lit-html/directives/live.js";
import {asList,describe,matchingOptions,selectionLimit,observedValues} from "./filter-values.js";
/** @import {Api,Item} from "./ui.js" */

/** @param {string} key @param {Item} field @param {Item} period @param {Api} api
 * @param {Map<string,string[]>} pending @param {AbortSignal} signal */
export function filterControl(key,field,period,api,pending,signal){
  const id="values-"+(field.prefix||"")+key;
  const label=field.label;
  const selected=new Set(asList(period[key]));
  const choices=/** @type {Set<string>} */ (field.choices);
  let search="",message="",loaded="",expanded=false,active=-1;
  /** @type {HTMLElement} */
  let root;
  /** @type {HTMLInputElement} */
  let input;
  /** @type {string[]} */
  let options=[];
  const stage=()=>{
    for(const id of field.ids)pending.set("filter."+id,search?[search]:[...selected]);
  };
  stage();

  function close(){
    if(!expanded)return;
    expanded=false;
    active=-1;
    draw();
  }
  async function load(){
    const form=input.form;
    if(!form||field.enumerated)return;
    const dates=new FormData(form);
    const from=dates.get("from"),to=dates.get("to");
    if(!from||!to||from>=to||loaded===from+"/"+to)return;
    const range=from+"/"+to;
    loaded=range;
    message="Loading values…";
    draw();
    try{
      const names=(await Promise.all(field.sources.map((/** @type {Item} */ source)=>
        observedValues(api,source,source.from||String(dates.get("from")),source.to||String(dates.get("to")),signal)))).flat();
      if(signal.aborted||loaded!==range)return;
      const focused=options[active];
      choices.clear();
      for(const value of names)choices.add(value);
      message=choices.size?"":"No values in this period. Enter an exact value.";
      draw(focused);
    }catch{
      if(signal.aborted||loaded!==range)return;
      loaded="";
      message="Could not load all values. Try a shorter period or enter an exact value.";
      draw();
    }
  }
  function open(){
    if(expanded)return;
    expanded=true;
    const rect=input.getBoundingClientRect();
    const below=innerHeight-rect.bottom;
    const above=below<230&&rect.top>below;
    root.classList.toggle("opens-up",above);
    root.style.setProperty("--menu-room",Math.max(108,(above?rect.top:below)-18)+"px");
    draw();
    void load();
  }
  /** @param {string} value */
  function toggle(value){
    if(!selected.delete(value)){
      if(selected.size>=selectionLimit)return;
      selected.add(value);
    }
    search="";
    stage();
    draw(value);
    input.select();
    input.dispatchEvent(new Event("change",{bubbles:true}));
  }
  /** @param {KeyboardEvent} event */
  function keydown(event){
    if(event.isComposing)return;
    if(event.key==="ArrowDown"||event.key==="ArrowUp"){
      event.preventDefault();
      open();
      if(!options.length)return;
      const down=event.key==="ArrowDown";
      active=active<0?(down?0:options.length-1):
        Math.max(0,Math.min(options.length-1,active+(down?1:-1)));
      draw();
      root.querySelector(".current-option")?.scrollIntoView({block:"nearest"});
    }else if(expanded&&event.key==="Enter"&&(active>=0||search)){
      event.preventDefault();
      toggle(options[active]??(options.includes(search)?search:options[0]));
    }else if(expanded&&event.key==="Escape"){
      event.preventDefault();
      event.stopPropagation();
      search="";
      stage();
      close();
    }
  }
  /** @param {string} [focused] */
  function draw(focused){
    const result=matchingOptions(choices,selected,search);
    options=result.options;
    if(focused!==undefined)active=options.indexOf(focused);
    const value=search||describe([...selected]);
    render(html`
      <label for=${id+"-input"}>${label}</label>
      <div class="filter-field">
        <input id=${id+"-input"} role="combobox" autocomplete="off" placeholder="All"
          aria-autocomplete="list" aria-expanded=${String(expanded)} aria-controls=${id}
          aria-activedescendant=${active<0?nothing:id+"-"+active}
          .value=${live(value)} title=${value}
          @click=${()=>{if(!expanded){open();input.select();}}}
          @input=${()=>{search=input.value;if(!search)selected.clear();active=-1;stage();open();draw();}}
          @keydown=${keydown} @blur=${close}>
        ${value?html`<button type="button" class="filter-clear" aria-label=${"Clear "+label}
          @mousedown=${keepFocus} @click=${()=>{
            selected.clear();search="";active=-1;expanded=false;stage();draw();input.focus();input.dispatchEvent(new Event("change",{bubbles:true}));
          }}>×</button>`:""}
        <button type="button" class="filter-toggle" tabindex="-1" aria-label=${"Choose "+label+" values"}
          aria-expanded=${String(expanded)} aria-controls=${id}
          @mousedown=${keepFocus} @click=${()=>{
            input.focus();
            if(expanded)close();else{open();input.select();}
          }}><span aria-hidden="true"></span></button>
        <div class="filter-menu" ?hidden=${!expanded} @mousedown=${keepFocus}>
          <div class="filter-heading">
          <button type="button" class="filter-done" tabindex="-1" @click=${()=>{close();input.focus();}}>Done</button>
          <div class="filter-status" role="status">${message||
            (selected.size===selectionLimit?"Selection limit reached":selected.size?selected.size+" selected":"Choose one or more")}</div></div>
          <div role="listbox" id=${id} aria-label=${label+" values"} aria-multiselectable="true">
            ${expanded?options.map((option,i)=>html`
              <div role="option" id=${id+"-"+i} class=${active===i?"current-option":""}
                aria-selected=${String(selected.has(option))}
                aria-disabled=${String(!selected.has(option)&&selected.size>=selectionLimit)}
                @click=${()=>toggle(option)}>
                <span aria-hidden="true">${selected.has(option)?"✓":""}</span>
                ${result.custom&&option===search?"Use “"+option+"”":option}
              </div>`):""}
          </div>
          ${result.truncated?html`<small>Type to narrow the results.</small>`:""}
        </div>
      </div>`,root);
    input=/** @type {HTMLInputElement} */(root.querySelector("input"));
  }
  return html`<div class="filter-control" ${ref(el=>{
    if(el){root=/** @type {HTMLElement} */(el);draw();}
  })}></div>`;
}

/** Keep keyboard focus on the combobox while clicking an option.
 * @param {MouseEvent} e */
function keepFocus(e){e.preventDefault();}
