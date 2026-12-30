import {html,render} from "./ui.js";
import {chartData,format,periodLabel} from "./series.js";
import {chooseGroups} from "./group-picker.js";
import {eventSpans,eventCaption} from "./event-range.js";
import {windowOf,cellIndex} from "./advanced-series.js";
import {plot} from "./advanced-plot.js";
/** @import {Item} from "./ui.js" */
let sequence=0;
const maxGroups=6;

/** @param {HTMLElement} stage @param {Item} widget @param {Item} metric @param {Item} data
 * @param {()=>string[]} palette @param {AbortSignal} signal @param {(point:Item|undefined)=>any} detail */
export function advanced(stage,widget,metric,data,palette,signal,detail){
  const prefix="harbor-advanced-"+(++sequence)+"-";
  const model=chartData(data,widget);
  const names=model.series.map(s=>s.name);
  let picked=names.slice(0,maxGroups);
  const hidden=new Set();
  let width=stage.clientWidth,start=0,size=0,focus=-1,pinned=false;
  /** @type {Item[]} */
  let rows=[];
  /** @type {string[]} */
  let labels=[];
  /** @type {import("./event-range.js").EventSpan[]} */
  let events=[];
  let left=0,span=1;
  render(html`<div class="advanced-controls"></div>
    <div class="advanced-plot" role="group" tabindex="0"
      aria-label=${widget.title+". Arrow keys inspect values. Home and End jump. Enter pins. Escape clears."}></div>
    <output class="advanced-reading" aria-live="polite"></output>
    <div class="advanced-events"></div>
    <dialog class="series-dialog" aria-label="Choose visible groups"></dialog>`,stage);
  /** @param {string} selector */
  const part=selector=>/** @type {HTMLElement} */(stage.querySelector(selector));
  const controls=part(".advanced-controls"),node=part(".advanced-plot"),output=part("output");
  const dialog=/** @type {HTMLDialogElement} */(part("dialog"));

  function clear(){
    focus=-1;
    pinned=false;
    node.querySelector(".bucket-cursor")?.setAttribute("visibility","hidden");
    render(html`<span class="inspection-hint">Hover, tap or use arrow keys to inspect.</span>`,output);
  }
  /** @param {number} index */
  function inspect(index){
    focus=Math.min(labels.length-1,Math.max(0,index));
    const label=labels[focus];
    const cursor=node.querySelector(".bucket-cursor");
    cursor?.setAttribute("x",String(left+focus*span/labels.length));
    cursor?.setAttribute("visibility","visible");
    render(html`<strong>${periodLabel(label,data)} · ${data.timeZone}</strong>
      ${rows.map(row=>{
        const point=model.point(row.name,label);
        return html`<span class="advanced-value">${swatch(row)}<span>${row.name}</span>
          <b>${format(point?.exactValue??point?.value??null,data.precision)} ${data.unit}</b>
          ${pinned&&point?detail(point):""}</span>`;
      })}
      ${events.filter(e=>e.first<=focus&&focus<=e.last).map(e=>html`<span>${eventCaption(e.note)} · ${e.note.text}</span>`)}
      ${pinned?html`<button @click=${clear}>Unpin</button>`:""}`,output);
  }
  /** @param {Item} row */
  function swatch(row){
    return html`<i aria-hidden="true" class="advanced-swatch" data-slot=${row.slot}
      style=${"background-color:"+row.color}></i>`;
  }
  /** @param {PointerEvent|MouseEvent} e */
  function hit(e){
    return cellIndex(e.clientX-node.getBoundingClientRect().left-left,span,labels.length);
  }
  node.addEventListener("pointermove",e=>{
    if(!pinned&&e.pointerType!=="touch"&&hit(e)!==focus)inspect(hit(e));
  },{signal});
  node.addEventListener("pointerleave",()=>{if(!pinned&&!node.matches(":focus-visible"))clear();},{signal});
  node.addEventListener("click",e=>{
    if(pinned&&hit(e)===focus){clear();return;}
    pinned=true;
    inspect(hit(e));
  },{signal});
  node.addEventListener("focus",()=>{if(node.matches(":focus-visible")&&!pinned)inspect(0);},{signal});
  node.addEventListener("blur",()=>{if(!pinned)clear();},{signal});
  node.addEventListener("keydown",e=>{
    if(e.key==="Escape"){clear();return;}
    if(e.key==="Enter"||e.key===" "){
      e.preventDefault();
      pinned=!pinned;
      inspect(Math.max(0,focus));
      return;
    }
    const next=e.key==="Home"?0:e.key==="End"?labels.length-1:e.key==="ArrowLeft"?focus-1:
      e.key==="ArrowRight"?focus+1:null;
    if(next==null)return;
    e.preventDefault();
    inspect(next);
  },{signal});
  function choose(){
    chooseGroups(dialog,names,picked,maxGroups,selection=>{
      picked=selection;
      hidden.clear();
      dialog.close();
      draw();
    });
    dialog.showModal();
  }
  /** @param {string} name @param {boolean} isolate */
  function toggle(name,isolate){
    if(isolate){
      const solo=!hidden.has(name)&&rows.length===1;
      hidden.clear();
      if(!solo)for(const other of picked)if(other!==name)hidden.add(other);
    }else if(hidden.has(name))hidden.delete(name);
    else if(rows.length>1)hidden.add(name);
    else hidden.clear();
    draw();
  }
  /** @param {number} next @param {number} count */
  function move(next,count){
    start=next;
    size=count;
    draw();
  }
  function draw(){
    if(signal.aborted)return;
    const capacity=Math.max(4,Math.min(96,Math.floor((width-78)/10)));
    const window=windowOf(model.labels.length,start,Math.min(size||capacity,capacity));
    start=window.start;
    const count=window.count;
    labels=model.labels.slice(start,start+count);
    const colors=palette();
    const legend=picked.map((name,slot)=>({name,slot,color:colors[slot%colors.length]}));
    rows=legend.filter(r=>!hidden.has(r.name)).map(row=>({...row,
      values:labels.map(label=>model.point(row.name,label)?.value??null)}));
    events=eventSpans(widget.annotations,data,labels,rows.map(r=>r.name));
    const frame=plot({width:Math.max(160,width),rows,labels,prefix,events});
    left=frame.left;
    span=frame.span;
    render(frame.graphic,node);
    render(html`<div class="advanced-range">
      ${model.labels.length>count?html`<button aria-label="Previous range" ?disabled=${start===0}
        @click=${()=>move(start-count,size)}>‹</button>`:""}
      <span>${labels[0]}${count>1?" – "+labels.at(-1):""}</span>
      ${model.labels.length>count?html`<button aria-label="Next range" ?disabled=${start+count>=model.labels.length}
        @click=${()=>move(start+count,size)}>›</button>`:""}
      <button aria-label="Zoom in" ?disabled=${count<=3} @click=${()=>move(start,Math.ceil(count/2))}>+</button>
      <button aria-label="Zoom out" ?disabled=${count>=Math.min(capacity,model.labels.length)}
        @click=${()=>move(start,count*2)}>−</button>
      ${names.length>maxGroups?html`<button @click=${choose}>Choose groups</button>`:""}
    </div>
    <div class="advanced-legend" role="group" aria-label="Visible series">
      ${legend.map(row=>html`<button aria-pressed=${!hidden.has(row.name)}
        title=${row.name+" · Select to toggle. Shift + select to isolate."}
        @click=${(/** @type {MouseEvent} */ e)=>toggle(row.name,e.shiftKey)}>${swatch(row)}${row.name}</button>`)}
    </div>
    <div class="advanced-caption">${metric.name} · ${data.unit} · ${rows.length} of ${names.length} groups
      ${rows.length<names.length?" · Partial stack":""}
      ${rows.some(r=>r.values.includes(null))?" · Dash marks a missing reading":""}</div>`,controls);
    render(events.length?html`<details class="chart-events"><summary>Chart events (${events.length})</summary>
      ${events.map(({note})=>html`<p><b>${eventCaption(note)}</b><br>${note.text}</p>`)}</details>`:"",part(".advanced-events"));
    clear();
  }
  draw();
  const observer=new ResizeObserver(()=>{
    if(width===stage.clientWidth||signal.aborted)return;
    width=stage.clientWidth;
    draw();
  });
  observer.observe(stage);
  window.addEventListener("harbor-theme",draw,{signal});
  signal.addEventListener("abort",()=>observer.disconnect(),{once:true});
}
