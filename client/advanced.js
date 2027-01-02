import {html,render} from "./ui.js";
import {chartData,format,periodLabel} from "./series.js";
import {chooseGroups} from "./group-picker.js";
import {eventSpans,eventCaption} from "./event-range.js";
import {windowOf,cellIndex,navigateCell,toggleSeries,heatScale,pairedScale} from "./advanced-series.js";
import {plot} from "./advanced-plot.js";
/** @import {Item} from "./ui.js" */
let sequence=0;
const maxGroups=6;

/** @param {HTMLElement} stage @param {Item} widget @param {Item} metric @param {Item} data
 * @param {()=>string[]} palette @param {AbortSignal} signal @param {(point:Item|undefined)=>any} detail
 * @param {ReturnType<typeof import("./advanced-series.js").pairSeries>} [pair] */
export function advanced(stage,widget,metric,data,palette,signal,detail,pair){
  const prefix="harbor-advanced-"+(++sequence)+"-";
  const domain=widget.type==="heatmap"?heatScale(data.points):null;
  const model=pair??chartData(data,widget);
  const whole=data.precision===0&&data.points.every((/** @type {Item} */ p)=>p.value==null||Number.isInteger(p.value));
  const axes=pair?pairedScale(pair.series.map(s=>s.data)):null;
  const names=model.series.map(s=>s.name);
  let picked=names.slice(0,maxGroups);
  const hidden=new Set();
  let width=stage.clientWidth,start=-1,size=0,focus=-1,pinned=false;
  /** @type {Item[]} */
  let rows=[];
  /** @type {string[]} */
  let labels=[];
  /** @type {import("./event-range.js").EventSpan[]} */
  let events=[];
  let left=0,span=1,top=0,bottom=0,rowIndex=0;
  render(html`<div class="advanced-surface">
    <div class="advanced-controls"></div>
    <div class="advanced-plot" role="group" tabindex="0"
      aria-label=${widget.title+". Arrow keys inspect values. Home and End jump. Enter pins. Escape clears."}></div>
    <output class="advanced-reading" aria-live="polite"></output>
    <div class="advanced-events"></div>
    <dialog class="series-dialog" aria-label="Choose visible groups">
      <form method="dialog" class="row"><strong>Visible groups</strong><button>Close</button></form>
      <div class="group-picker"></div>
    </dialog></div>
    <dialog class="chart-large" aria-label=${widget.title}><form method="dialog" class="row">
      <strong>${widget.title}</strong><button>Close</button></form></dialog>`,stage);
  /** @param {string} selector */
  const part=selector=>/** @type {HTMLElement} */(stage.querySelector(selector));
  const controls=part(".advanced-controls"),node=part(".advanced-plot"),output=part("output");
  const dialog=/** @type {HTMLDialogElement} */(part(".series-dialog"));
  const large=/** @type {HTMLDialogElement} */(part(".chart-large"));
  const surface=part(".advanced-surface");
  function expand(){
    large.append(surface);
    large.showModal();
    width=surface.clientWidth;
    draw();
  }
  large.addEventListener("close",()=>{
    if(signal.aborted)return;
    stage.prepend(surface);
    width=surface.clientWidth;
    draw();
    part(".expand-chart").focus();
  },{signal});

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
    if(domain)cursor?.setAttribute("y",String(top+rowIndex*(bottom-top)/rows.length));
    cursor?.setAttribute("visibility","visible");
    render(html`<strong>${pinned?"Pinned · ":""}${periodLabel(label,data)} · ${data.timeZone??metric.schema.timeZone}</strong>
      ${(domain?[rows[rowIndex]]:rows).map(row=>{
        const point=model.point(row.name,label);
        const reading=pair?.series[row.slot].data??data;
        return html`<span class="advanced-value">${swatch(row)}<span>${row.name}</span>
          <b>${format(point?.exactValue??point?.value??null,reading.precision)} ${reading.unit}${point?.missingSummand?" · Partial sum":""}</b>
          ${!pair&&pinned&&point?detail(point):""}</span>`;
      })}
      ${events.filter(e=>e.first<=focus&&focus<=e.last).map(e=>html`<span>${eventCaption(e.note)} · ${e.note.text}</span>`)}
      ${pinned?html`<button @click=${clear}>Unpin</button>`:""}`,output);
  }
  /** @param {Item} row */
  function swatch(row){
    if(pair)return html`<i aria-hidden="true" class="axis-key" data-slot=${row.slot}
      style=${"border-color:"+row.color}></i>`;
    if(domain)return html`<strong class="row-index">${row.slot+1}</strong>`;
    return html`<i aria-hidden="true" class="advanced-swatch" data-slot=${row.slot}
      style=${"background-color:"+row.color}></i>`;
  }
  /** @param {PointerEvent|MouseEvent} e */
  function hit(e){
    const rect=node.getBoundingClientRect();
    if(domain)rowIndex=cellIndex(e.clientY-rect.top-top,bottom-top,rows.length);
    return cellIndex(e.clientX-rect.left-left,span,labels.length);
  }
  node.addEventListener("pointermove",e=>{
    if(pinned||e.pointerType==="touch")return;
    const before=rowIndex;
    const next=hit(e);
    if(before!==rowIndex||next!==focus)inspect(next);
  },{signal});
  node.addEventListener("pointerleave",()=>{if(!pinned&&!node.matches(":focus-visible"))clear();},{signal});
  node.addEventListener("click",e=>{
    const before=rowIndex;
    const next=hit(e);
    if(pinned&&next===focus&&before===rowIndex){clear();return;}
    pinned=true;
    inspect(next);
  },{signal});
  node.addEventListener("focus",()=>{if(node.matches(":focus-visible")&&!pinned)inspect(0);},{signal});
  node.addEventListener("blur",()=>{if(!pinned)clear();},{signal});
  node.addEventListener("keydown",e=>{
    if(e.key==="Escape"&&focus>=0){e.preventDefault();clear();return;}
    if(e.key==="Enter"||e.key===" "){
      e.preventDefault();
      pinned=!pinned;
      inspect(Math.max(0,focus));
      return;
    }
    const next=navigateCell(e.key,focus,rowIndex,labels.length,domain?rows.length:0);
    if(next==null)return;
    e.preventDefault();
    rowIndex=next.row;
    inspect(next.column);
  },{signal});
  function choose(){
    const picker=part(".group-picker");
    render(null,picker);
    chooseGroups(picker,names,picked,maxGroups,selection=>{
      picked=selection;
      hidden.clear();
      dialog.close();
      draw();
    });
    dialog.showModal();
  }
  /** @param {string} name @param {boolean} isolate */
  function toggle(name,isolate){
    toggleSeries(picked,hidden,name,isolate);
    draw();
  }
  /** @param {number} next @param {number} count */
  function move(next,count){
    start=next;
    size=count;
    draw();
  }
  /** @param {number} count */
  function zoom(count){
    const center=focus>=0?focus:Math.floor(labels.length/2);
    move(start+center-Math.floor(count/2),count);
  }
  function draw(){
    if(signal.aborted)return;
    const reserved=pair?132:domain?Math.min(140,width*.29+8):78;
    const capacity=Math.max(4,Math.min(96,Math.floor((width-reserved)/10)));
    if(start<0){
      const first=model.labels.findIndex(label=>picked.some(name=>model.point(name,label)?.value!=null));
      start=first>=capacity?Math.max(0,first-1):0;
    }
    const window=windowOf(model.labels.length,start,Math.min(size||capacity,capacity));
    start=window.start;
    const count=window.count;
    labels=model.labels.slice(start,start+count);
    const colors=palette();
    const legend=picked.map((name,slot)=>({name,slot,color:colors[slot%colors.length]}));
    rows=legend.filter(r=>!hidden.has(r.name)).map(row=>({...row,
      values:labels.map(label=>model.point(row.name,label)?.value??null)}));
    events=eventSpans(widget.annotations,data,labels,rows.map(r=>r.name));
    const spansYears=model.labels[0]?.slice(0,4)!==model.labels.at(-1)?.slice(0,4);
    const frame=plot({width:Math.max(160,width),rows,labels,prefix,events,domain,axes,whole,
      spansYears,interval:data.interval});
    rowIndex=0;
    top=frame.top;
    bottom=frame.bottom;
    left=frame.left;
    span=frame.span;
    render(frame.graphic,node);
    render(html`<div class="advanced-range">
      ${model.labels.length>count?html`<button aria-label="Previous range" ?disabled=${start===0}
        @click=${()=>move(start-count,size)}>‹</button>`:""}
      <span aria-live="polite">${count===1?periodLabel(labels[0],data):
        (labels[0]<data.from?data.from:labels[0])+" – "+periodLabel(labels[count-1],data).split(" – ").at(-1)}</span>
      ${model.labels.length>count?html`<button aria-label="Next range" ?disabled=${start+count>=model.labels.length}
        @click=${()=>move(start+count,size)}>›</button>`:""}
      ${model.labels.length>3?html`
        <button aria-label="Zoom in" ?disabled=${count<=3} @click=${()=>zoom(Math.ceil(count/2))}>+</button>
        <button aria-label="Zoom out" ?disabled=${count>=Math.min(capacity,model.labels.length)}
          @click=${()=>zoom(count*2)}>−</button>`:""}
      ${!large.open?html`<button class="expand-chart" @click=${expand}>Expand</button>`:""}
      ${hidden.size?html`<button @click=${()=>{hidden.clear();draw();}}>Show all</button>`:""}
      ${names.length>maxGroups?html`<button @click=${choose}>Choose groups</button>`:""}
    </div>
    <div class="advanced-legend" role="group" aria-label="Visible series">
      ${legend.map(row=>legend.length===1?html`<span class="single-group">${swatch(row)}${row.name}</span>`:
        html`<button aria-pressed=${!hidden.has(row.name)}
        title=${row.name+" · Select to toggle. Shift + select to isolate."}
        @click=${(/** @type {MouseEvent} */ e)=>toggle(row.name,e.shiftKey)}>${swatch(row)}${row.name}</button>`)}
    </div>
    ${pair?html`<div class="advanced-caption">Separate scales · shared zero · gaps indicate missing values</div>`:
    html`<div class="advanced-caption">${metric.name} · ${data.unit} · ${rows.length} of ${names.length} ${names.length===1?"group":"groups"}
      ${domain?html`<div class="heat-key">
        ${domain.low<0?html`<span>${format(-domain.extent,data.precision)}</span><i class="negative"></i>`:""}
        <span>0</span>${domain.high>0?html`<i class="positive"></i><span>${format(domain.extent,data.precision)}</span>`:""}
        <span><i class="absent"></i>Missing</span></div>`:html`
          ${rows.length<names.length?" · Partial stack":""}
          ${rows.some(r=>r.values.includes(null))?" · Dash marks a missing reading":""}`}</div>`}`,controls);
    render(events.length?html`<details class="chart-events"><summary>Chart events (${events.length})</summary>
      ${events.map(({note})=>html`<p><b>${eventCaption(note)}</b><br>${note.text}</p>`)}</details>`:"",part(".advanced-events"));
    clear();
  }
  draw();
  const observer=new ResizeObserver(()=>{
    if(width===surface.clientWidth||signal.aborted)return;
    width=surface.clientWidth;
    draw();
  });
  observer.observe(surface);
  window.addEventListener("harbor-theme",draw,{signal});
  signal.addEventListener("abort",()=>{
    observer.disconnect();
    if(dialog.open)dialog.close();
    if(large.open)large.close();
  },{once:true});
}
