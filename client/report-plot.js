import {html,render,table} from "./ui.js";
import {groupLabel,format} from "./series.js";
import {plotRows,nines,percentLabel,joinRows,columnSum} from "./report-data.js";
import "./report-plot.css";
/** @import {Item} from "./ui.js" */

/** @param {HTMLElement} node @param {Item} w @param {Item} metric @param {Item} data
 * @param {string[]} palette @param {(p:Item)=>any} detail @param {AbortSignal} signal */
export function reportPlot(node,w,metric,data,palette,detail,signal){
  node.className="report-plot";
  /** @type {Item[]} */
  const points=data.points.filter((/** @type {Item} */p)=>p.value!=null);
  if(points.some(p=>p.value<0||w.type==="availability"&&p.value>100)){
    node.textContent="This scale cannot represent the values. Open View values.";return;
  }
  if(w.type==="ring"){
    const total=points.reduce((sum,p)=>sum+p.value,0);
    if(!total){node.textContent="No positive values";return;}
    const positive=points.filter(p=>p.value>0);
    let offset=0;
    /** @param {number} i */
    const color=i=>palette[i%palette.length];
    const stops=positive.map((p,i)=>{
      const start=offset;
      offset+=p.value*100/total;
      return color(i)+" "+start+"% "+offset+"%";
    });
    /** @param {Item} p */
    function highlight(p){
      const text=node.querySelector("output");
      if(text)text.textContent=format(p.value,data.precision)+" · "+percentLabel(p.value*100/total);
    }
    const reset=()=>{const text=node.querySelector("output");if(text)text.textContent=format(total,data.precision);};
    render(html`<div class="ring-layout">
      <div class="ring-figure" style=${"background:conic-gradient("+stops.join(",")+")"}
        @pointermove=${(/** @type {PointerEvent} */ e)=>{
          const r=/** @type {HTMLElement} */(e.currentTarget).getBoundingClientRect();
          let value=((Math.atan2(e.clientX-r.left-r.width/2,r.top+r.height/2-e.clientY)/(2*Math.PI)+1)%1)*total;
          for(const p of positive){value-=p.value;if(value<0){highlight(p);break;}}
        }} @pointerleave=${reset}><output aria-live="polite">${format(total,data.precision)}</output></div>
      <div class="ring-legend">${positive.map((p,i)=>html`<div class="row">
        <button @focus=${()=>highlight(p)} @click=${()=>highlight(p)} @mouseenter=${()=>highlight(p)}
          @blur=${reset} @mouseleave=${reset}>
          <i style=${"background:"+color(i)}></i>${groupLabel(p.group)}
          <strong>${format(p.value,data.precision)}</strong> ${percentLabel(p.value*100/total)}
        </button>${detail(p)}</div>`)}</div></div>`,node);
    return;
  }
  const model=plotRows(points,w.type,["ratioOfSums","percentOfTotal"].includes(metric.aggregation),data.unit,data);
  if(model.invalid){node.textContent="Groups do not share one population. Open View values.";return;}
  draw(node,w.type,model.rows,model.names,palette,data.precision,data.unit,detail,signal);
}

/** @param {HTMLElement} node @param {Item} panel @param {Item[]} members @param {Item} data
 * @param {(w:Item)=>string} color @param {AbortSignal} signal */
export function combine(node,panel,members,data,color,signal){
  const series=members.map(w=>data[w.id]);
  if(series.some(s=>!s?.points||s.from!==series[0].from||s.to!==series[0].to||s.timeZone!==series[0].timeZone))
    throw Error("Incompatible inputs");
  const rows=joinRows(series),names=members.map(w=>w.tab);
  const columns=[(members[0].groupBy||"Period").replaceAll("_"," "),...names.map((n,i)=>n+" ("+series[i].unit+")")];
  const totals=panel.totals&&rows.length?["Total",...series.map(s=>{
    return format(/** @type {any} */(columnSum(s.points)),s.precision);
  })]:null;
  let order=-1,descending=true,limit=30;
  /** @param {number} i */
  const sort=i=>{descending=order===i?!descending:true;order=i;limit=30;list();};
  function list(){
    const sorted=order<0?rows:[...rows].sort((a,b)=>{
      const av=a.cells[order]?.value,bv=b.cells[order]?.value;
      if(av==null||bv==null)return Number(av==null)-Number(bv==null);
      return (av-bv)*(descending?-1:1);
    });
    render(html`<div class="matrix">
        ${table([columns[0],...columns.slice(1).map((text,i)=>html`<button @click=${()=>sort(i)}>
          ${text} ${order===i?descending?"↓":"↑":"↕"}</button>`)],
          [...sorted.slice(0,limit).map(r=>[r.label,...series.map((s,i)=>format(r.cells[i]?.exactValue??r.cells[i]?.value??null,s.precision))]),
            ...(totals&&limit>=rows.length?[totals]:[])])}
        ${limit<rows.length?html`<button @click=${()=>{limit+=30;list();}}>Show more</button>`:""}
      </div>${panel.help?html`<small>${panel.help}</small>`:""}`,node);
  }
  if(panel.mode==="matrix"){list();return;}
  if(rows.some(r=>r.cells.some(c=>c?.value<0)))throw Error("Non-negative values required");
  const positions=members.map(color);
  const palette=["--chart-bar","--chart-coral","--chart-violet","--chart-gold","--chart-teal"].map(
    k=>getComputedStyle(document.documentElement).getPropertyValue(k).trim());
  const colors=positions.map((c,i)=>positions.indexOf(c)===i?c:palette[i%palette.length]);
  render(html`<div class="report-plot"></div><details><summary>View values</summary>
    ${table(columns,rows.map(r=>[r.label,...series.map((s,i)=>format(r.cells[i]?.value??null,s.precision))]))}
    </details>`,node);
  draw(/** @type {HTMLElement} */(node.querySelector(".report-plot")),panel.mode,rows,names,colors,
    Math.max(...series.map(s=>s.precision)),series[0].unit,()=>"",signal);
}

/** @param {HTMLElement} node @param {string} type @param {{label:string,cells:(Item|null)[]}[]} rows
 * @param {string[]} names @param {string[]} colors @param {number} precision @param {string} unit
 * @param {(p:Item)=>any} detail @param {AbortSignal} signal */
function draw(node,type,rows,names,colors,precision,unit,detail,signal){
  const shares=type==="shareBar",sla=type==="availability",stack=shares||type==="stack";
  const single=names.length===1;
  if(!names.length||!rows.length){node.textContent="No observations in this period";return;}
  /** @param {Item} p */
  const magnitude=p=>sla?nines(p.value):shares?p.share:p.value;
  /** @param {Item} p */
  const value=p=>sla?percentLabel(p.value):shares?percentLabel(p.share):format(p.value,precision);
  const max=rows.reduce((largest,r)=>{
    let amount=0;
    for(const p of r.cells)if(p)amount=stack?amount+magnitude(p):Math.max(amount,magnitude(p));
    return Math.max(largest,amount);
  },0);
  const top=sla?Math.max(1,Math.ceil(max)):shares?100:Math.max(1,Math.ceil(max*1.07));
  const intervals=sla?top:precision===0&&top<=5?top:4;
  /** @param {number} n */
  const tick=n=>sla?percentLabel(100*(1-10**-n)):new Intl.NumberFormat("en",
    {maximumFractionDigits:2,notation:"compact"}).format(n)+(shares?"%":"");
  /** @param {number} i */
  const color=i=>colors[i%colors.length];
  const monthly=rows.every(r=>/^\d{4}-\d{2}-01$/.test(r.label));
  const axis=sla?70:50;
  let width=node.clientWidth;
  const sameYear=monthly&&rows.every(r=>r.label.slice(0,4)===rows[0].label.slice(0,4));
  const shortMonths=()=>sameYear&&width-axis-4<Math.min(rows.length,6)*59;
  const capacity=()=>Math.max(1,Math.floor((width-axis-4)/Math.max(shortMonths()?34:monthly?59:80,stack?0:names.length*34)));
  let size=capacity();
  let start=0,pinned=false;
  /** @param {string} text */
  const label=text=>monthly?
    new Intl.DateTimeFormat("en",{month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(text)):text;
  /** @param {Item} p @param {string} key @param {number} i @param {boolean} lock */
  function inspect(p,key,i,lock){
    if(pinned&&!lock)return;
    pinned=lock;
    const out=/** @type {HTMLElement} */(node.querySelector("output"));
    render(html`${label(key)} · ${names[i]} <strong>${value(p)}</strong>
      ${shares?html` · ${p.rate?String(p.rate.numerator)+" / "+String(p.rate.denominator):format(p.value,precision)+" "+unit}`:""}
      ${lock?detail(p):""}`,out);
  }
  function clear(){
    pinned=false;
    render(null,/** @type {HTMLElement} */(node.querySelector("output")));
  }
  function paint(){
    const part=rows.slice(start,start+size);
    const longest=part.reduce((len,r)=>r.cells.reduce((n,p)=>p?Math.max(n,value(p).length):n,len),0);
    const showLabels=!stack&&width-axis-4>part.length*names.length*(longest*6.7+6);
    render(html`<div class="report-graph" style=${"--axis:"+axis+"px"}
      @mouseleave=${()=>{if(!pinned)clear();}}
      @keydown=${(/** @type {KeyboardEvent} */e)=>{
        if(e.key==="Escape"){clear();return;}
        const buttons=Array.from(node.querySelectorAll(".report-graph button"));
        const idx=buttons.indexOf(/** @type {Element} */(e.target));
        const dest=new Map([["ArrowLeft",idx-1],["ArrowRight",idx+1],["Home",0],["End",buttons.length-1]]).get(e.key);
        if(dest!=null&&buttons[dest]){e.preventDefault();pinned=false;/** @type {HTMLElement} */(buttons[dest]).focus();}
      }}>
      ${Array.from({length:intervals+1},(_,i)=>html`<div class="report-rule" style=${"bottom:"+i*100/intervals+"%"}>
        <span>${tick(top*i/intervals)}</span></div>`)}
      ${part.map(r=>html`<div class="report-column" data-bucket=${r.label}><div class=${stack?"report-bars stack":"report-bars"}>
        ${r.cells.every(p=>!p)?html`<span title="No plottable values" role="img"
          aria-label=${label(r.label)+" · No plottable values"}>—</span>`:""}
        ${r.cells.map((p,i)=>!p?"":html`<button
          aria-label=${label(r.label)+" · "+names[i]+" "+value(p)}
          style=${"height:"+Math.min(100,magnitude(p)*100/top)+"%;--fill:"+color(i)}
          @focus=${()=>{pinned=false;inspect(p,r.label,i,false);}}
          @pointerenter=${()=>inspect(p,r.label,i,false)}
          @click=${()=>inspect(p,r.label,i,true)}>${showLabels?html`<b>${value(p)}</b>`:""}</button>`)}
        </div><span title=${label(r.label)}>${shortMonths()?label(r.label).split(" ")[0]:label(r.label)}</span></div>`)}
    </div>
    ${!single||shares?html`<div class="report-key">${names.map((n,i)=>html`<span><i style=${"background:"+color(i)}></i>${n}</span>`)}</div>`:""}
    ${rows.length>size?html`<div class="row"><button ?disabled=${!start} @click=${()=>{start-=size;paint();}}>Previous</button>
      ${start+1}–${start+part.length} of ${rows.length}
      <button ?disabled=${start+size>=rows.length} @click=${()=>{start+=size;paint();}}>Next</button></div>`:""}
    <output aria-live="polite"></output>`,node);
  }
  paint();
  const observer=new ResizeObserver(()=>{
    if(signal.aborted||width===node.clientWidth)return;
    width=node.clientWidth;
    size=capacity();
    start=Math.floor(start/size)*size;
    clear();paint();
  });
  signal.addEventListener("abort",()=>observer.disconnect(),{once:true});
  observer.observe(node);
}
