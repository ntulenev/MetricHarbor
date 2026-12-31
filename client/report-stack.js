import {html,render} from "./ui.js";
/** @import {Item} from "./ui.js" */

/** A subpixel segment cannot have a reliable pointer target. Each full column selects
 * a period. The key then exposes every series, including zero and missing cells.
 * @param {HTMLElement} node @param {{label:string,cells:(Item|null)[],zeroTotal?:boolean,emptyMeasure?:boolean}[]} rows
 * @param {string[]} names @param {(i:number)=>string} style @param {(p:Item)=>string} height
 * @param {(p:Item)=>string} reading @param {(s:string)=>string} label @param {(p:Item)=>any} detail */
export function stackPicker(node,rows,names,style,height,reading,label,detail){
  const key=document.createElement("div");
  key.className="stack-picker";
  let current=0,locked=false,pinned=-1;
  /** @param {number} index */
  function mark(index){
    for(const segment of node.querySelectorAll(".stack-segment")){
      segment.toggleAttribute("data-muted",index>=0&&segment.getAttribute("data-series")!==String(index));
    }
    for(const [i,button] of key.querySelectorAll("button.stack-choice").entries()){
      button.toggleAttribute("data-active",i===index);
      button.setAttribute("aria-pressed",String(i===pinned));
    }
  }
  /** @param {number} i */
  function select(i){
    pinned=i===pinned?-1:i;
    locked=true;
    mark(pinned);
    showReading();
  }
  function showReading(){
    const point=rows[current].cells[pinned];
    render(point?html`${names[pinned]} · ${reading(point)} ${detail(point)}`:null,
      /** @type {HTMLElement} */(key.querySelector("output")));
  }
  /** @param {typeof rows[number]} row */
  const description=row=>row.zeroTotal?"Zero total. Shares unavailable.":row.cells.every(p=>!p)?
    row.emptyMeasure?"No numeric values":"No observations":
    row.cells.filter(p=>p&&p.value>0).length+" of "+names.length+" categories drawn";
  /** @param {number} slot @param {boolean} lock */
  function choose(slot,lock){
    current=slot;
    locked=lock;
    pinned=-1;
    const row=rows[slot];
    for(const [i,button] of node.querySelectorAll(".stack-column").entries()){
      button.setAttribute("aria-pressed",String(i===slot));
      button.setAttribute("tabindex",i===slot?"0":"-1");
    }
    render(html`<div role="status"><strong>${label(row.label)}</strong> · ${description(row)}</div>
      <small>Choose a column with a tap or arrow key. Tab to inspect categories.</small>
      <div class="report-key" role="group" aria-label="Categories for ${label(row.label)}">
        ${names.map((name,i)=>{
          const point=row.cells[i];
          return html`<button type="button" class="stack-choice" aria-pressed="false"
            @focus=${()=>mark(i)} @blur=${()=>mark(pinned)}
            @pointerenter=${()=>mark(i)} @pointerleave=${()=>mark(pinned)}
            @click=${()=>select(i)}>
            <i aria-hidden="true" style=${style(i)}></i><span>${name}</span>
            <strong>${point?reading(point):"No observation"}</strong>
          </button>`;
        })}
      </div>
      <output aria-live="polite"></output>`,key);
    showReading();
    mark(-1);
  }
  function reset(){choose(current,false);}
  key.addEventListener("keydown",event=>{if(event.key==="Escape")reset();});
  /** @param {number} slot */
  function column(slot){
    const row=rows[slot];
    return html`<button type="button" class="stack-column" aria-pressed=${slot===current}
      aria-label=${label(row.label)+" · "+description(row)+" · Inspect all categories"}
      @focus=${()=>choose(slot,true)}
      @pointerenter=${()=>{if(!locked&&slot!==current)choose(slot,false);}}
      @click=${()=>choose(slot,true)}>
      ${row.zeroTotal?"0":row.cells.every(p=>!p)?"—":row.cells.map((p,i)=>!p||!p.value?"":html`<span
        aria-hidden="true" class="stack-segment" data-series=${i}
        style=${style(i)+";height:"+height(p)}></span>`)}
    </button>`;
  }
  return {key,column,reset};
}
