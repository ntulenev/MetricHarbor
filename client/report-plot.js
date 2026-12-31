import {html,render,table} from "./ui.js";
import {svg} from "lit-html";
import {readingNumber} from "./calculations.js";
import {scale} from "./timeline-scale.js";
import {groupLabel,format,timeTick} from "./series.js";
import {plotRows,nines,percentLabel,joinRows,columnSum,shareOf} from "./report-data.js";
import "./report-plot.css";
/** @import {Item} from "./ui.js" */

/** @param {HTMLElement} node @param {Item[]} points @param {Item} data
 * @param {string[]} palette @param {(p:Item)=>any} detail */
function ring(node,points,data,palette,detail){
  const total=columnSum(points);
  if(!total||total==="0"){node.textContent="No positive values";return;}
  let offset=0;
  const slices=points.filter(p=>p.value>0).map((point,index)=>{
    const exact=shareOf(point,total);
    const share=Number(exact);
    const item={point,share,offset,color:palette[index%palette.length],
      label:groupLabel(point.group),percent:percentLabel(exact??"0"),
      value:format(point.exactValue??point.value,data.precision)+" "+data.unit};
    offset+=share;
    return item;
  });
  const sum=format(/** @type {`${number}`} */(total),data.precision)+" "+data.unit;
  let active=-1,pinned=-1;
  /** @param {number} index */
  function show(index){
    if(index===active)return;
    /** @param {number} slot @param {boolean} visible */
    function mark(slot,visible){
      if(slot<0)return;
      arcs[slot].toggleAttribute("data-active",visible);
      buttons[slot].toggleAttribute("data-active",visible);
    }
    mark(active,false);
    active=index;
    mark(active,true);
    const slice=slices[index];
    center.textContent=slice?.percent??"Total";
    reading.textContent=slice?`${slice.label} · ${slice.value} · ${slice.percent}`:"Total · "+sum;
  }
  /** @param {number} index */
  function pin(index){
    if(pinned>=0)buttons[pinned].setAttribute("aria-pressed","false");
    pinned=index===pinned?-1:index;
    if(pinned>=0)buttons[pinned].setAttribute("aria-pressed","true");
    show(pinned);
  }
  render(html`<div class="ring-layout" @keydown=${(/** @type {KeyboardEvent} */e)=>{
      if(e.key==="Escape")pin(-1);
    }}>
    <div class="ring-figure">
      <svg viewBox="0 0 100 100" aria-hidden="true" @pointerleave=${()=>show(pinned)}>
        ${slices.map((s,i)=>svg`<circle cx="50" cy="50" r="40" fill="none" stroke=${s.color}
          transform="rotate(-90 50 50)" pathLength="100" stroke-width="14"
          stroke-dasharray=${s.share+" 100"} stroke-dashoffset=${-s.offset}
          @pointerenter=${()=>show(i)} @click=${()=>{
            buttons[i].focus({preventScroll:true});
            pin(i);
          }}/>`)}
      </svg><strong aria-hidden="true">Total</strong>
    </div>
    <div class="ring-legend">${slices.map((s,i)=>html`<div class="row">
      <button type="button" aria-pressed="false" class="ring-choice"
        @focus=${()=>show(i)} @click=${()=>pin(i)} @pointerenter=${()=>show(i)}
        @blur=${()=>show(pinned)} @pointerleave=${()=>show(pinned)}>
        <i style=${"background:"+s.color}></i>${s.label}
        <strong>${s.value}</strong> ${s.percent}
      </button>${detail(s.point)}</div>`)}</div>
    <output aria-live="polite">Total · ${sum}</output>
  </div>`,node);
  const arcs=node.querySelectorAll(".ring-figure circle");
  const buttons=/** @type {NodeListOf<HTMLButtonElement>} */(node.querySelectorAll(".ring-choice"));
  const center=/** @type {HTMLElement} */(node.querySelector(".ring-figure strong"));
  const reading=/** @type {HTMLElement} */(node.querySelector("output"));
}

/** @param {HTMLElement} node @param {Item} w @param {Item} metric @param {Item} data
 * @param {string[]} palette @param {(p:Item)=>any} detail @param {AbortSignal} signal */
export function reportPlot(node,w,metric,data,palette,detail,signal){
  node.className="report-plot";
  /** @type {Item[]} */
  const points=data.points.filter((/** @type {Item} */p)=>p.value!=null);
  if(points.some(p=>p.value<0||w.type==="availability"&&p.value>100)){
    node.textContent="This scale cannot represent the values. Open View values.";return;
  }
  if(w.type==="ring"){ring(node,points,data,palette,detail);return;}
  const model=plotRows(data.points,w.type,["ratioOfSums","percentOfTotal"].includes(metric.aggregation),data.unit,data,w);
  if(model.invalid){node.textContent="Groups do not share one population. Open View values.";return;}
  draw(node,w.type,model.rows,model.names,palette,data.precision,data.unit,detail,signal,w.type==="quarterBar"?"quarter":data.interval);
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
      return readingNumber(/** @type {Item} */(a.cells[order])).comparedTo(
        readingNumber(/** @type {Item} */(b.cells[order])))*(descending?-1:1);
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
    ${table(columns,rows.map(r=>[r.label,...series.map((s,i)=>format(r.cells[i]?.exactValue??r.cells[i]?.value??null,s.precision))]))}
    </details>`,node);
  draw(/** @type {HTMLElement} */(node.querySelector(".report-plot")),panel.mode,rows,names,colors,
    Math.max(...series.map(s=>s.precision)),series[0].unit,()=>"",signal,series[0].interval);
}

/** @param {HTMLElement} node @param {string} type @param {{label:string,cells:(Item|null)[],zeroTotal?:boolean,emptyMeasure?:boolean}[]} rows
 * @param {string[]} names @param {string[]} colors @param {number} precision @param {string} unit
 * @param {(p:Item)=>any} detail @param {AbortSignal} signal @param {string} interval */
function draw(node,type,rows,names,colors,precision,unit,detail,signal,interval){
  const shares=type==="shareBar",sla=type==="availability",stack=shares||type==="stack";
  const single=names.length===1&&names[0]===unit;
  if(!names.length||!rows.length){node.textContent="No observations in this period";return;}
  /** @param {Item} p */
  const magnitude=p=>sla?nines(p.value):shares?p.share??0:p.value;
  /** @param {Item} p */
  const value=p=>sla?percentLabel(p.exactValue??p.value):shares?
    p.exactShare==null?"Zero total":percentLabel(p.exactShare):format(p.exactValue??p.value,precision);
  const max=rows.reduce((largest,r)=>{
    let amount=0;
    for(const p of r.cells)if(p)amount=stack?amount+magnitude(p):Math.max(amount,magnitude(p));
    return Math.max(largest,amount);
  },0);
  const whole=precision===0&&rows.every(r=>r.cells.every(p=>!p||Number.isInteger(p.value)));
  const ticks=sla?Array.from({length:Math.max(1,Math.ceil(max))+1},(_,i)=>i):shares?[0,25,50,75,100]:
    scale([max],130,whole).ticks;
  const top=ticks.at(-1)??1;
  const compact=new Intl.NumberFormat("en",{maximumSignificantDigits:4,notation:"compact"});
  /** @param {number} n */
  const tick=n=>{
    if(sla)return percentLabel(100*(1-10**-n));
    const label=compact.format(n);
    return (label.length>7?n.toExponential(1):label)+(shares?"%":"");
  };
  /** @param {number} i */
  const color=i=>colors[i%colors.length];
  const monthly=interval==="month";
  const axis=Math.max(42,...ticks.map(n=>tick(n).length*7+9));
  let width=node.clientWidth;
  const sameYear=monthly&&rows.every(r=>r.label.slice(0,4)===rows[0].label.slice(0,4));
  const shortMonths=()=>sameYear&&width-axis-4<Math.min(rows.length,6)*64;
  const capacity=()=>Math.max(1,Math.floor((width-axis-4)/
    Math.max(shortMonths()?34:monthly?64:interval==="hour"?120:84,stack?0:names.length*34)));
  let size=capacity();
  let start=0,pinned=false;
  /** @param {string} text */
  const label=text=>timeTick(text,interval,true);
  /** @param {Item} p @param {string} key @param {number} i @param {boolean} lock */
  function inspect(p,key,i,lock){
    if(pinned&&!lock)return;
    pinned=lock;
    const out=/** @type {HTMLElement} */(node.querySelector("output"));
    render(html`${label(key)} · ${names[i]} <strong>${value(p)}${!single&&!shares&&!sla?" "+unit:""}</strong>
      ${shares?html` · ${p.rate?String(p.rate.numerator)+" / "+String(p.rate.denominator):format(p.exactValue??p.value,precision)+" "+unit}`:""}
      ${lock?detail(p):""}`,out);
  }
  /** @param {typeof rows[number]} row */
  function gapText(row){
    const reason=row.zeroTotal?"Zero total. Shares unavailable.":row.emptyMeasure?"No numeric values":"No observations";
    return label(row.label)+" · "+reason;
  }
  /** @param {typeof rows[number]} row @param {boolean} [lock] */
  function describeGap(row,lock=false){
    pinned=lock;
    render(gapText(row),/** @type {HTMLElement} */(node.querySelector("output")));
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
      ${ticks.map(n=>html`<div class="report-rule" style=${"bottom:"+n*100/top+"%"}>
        <span>${tick(n)}</span></div>`)}
      ${part.map(r=>html`<div class="report-column" data-bucket=${r.label}><div class=${stack?"report-bars stack":"report-bars"}>
        ${r.zeroTotal||r.cells.every(p=>!p)?html`<button class="report-gap"
          aria-label=${gapText(r)}
          @focus=${()=>describeGap(r)}
          @pointerenter=${()=>{if(!pinned)describeGap(r);}}
          @click=${()=>describeGap(r,true)}>${r.zeroTotal?"0":"—"}</button>`:""}
        ${r.cells.map((p,i)=>!p||r.zeroTotal||shares&&p.share===0?"":html`<button
          aria-label=${label(r.label)+" · "+names[i]+" "+value(p)}
          ?data-zero=${!stack&&p.value===0}
          style=${"height:"+Math.min(100,magnitude(p)*100/top)+"%;--fill:"+color(i)}
          @focus=${()=>{pinned=false;inspect(p,r.label,i,false);}}
          @pointerenter=${()=>inspect(p,r.label,i,false)}
          @click=${()=>inspect(p,r.label,i,true)}>${showLabels?html`<b>${value(p)}</b>`:""}</button>`)}
        </div><span title=${label(r.label)}>${shortMonths()?label(r.label).split(" ")[0]:label(r.label)}</span></div>`)}
    </div>
    ${part.some(r=>r.zeroTotal)?html`<small>0 marks a measured zero total. Shares are undefined.</small>`:""}
    ${!single||shares?html`<div class="report-key">${names.map((n,i)=>html`<span><i style=${"background:"+color(i)}></i>${n}</span>`)}</div>`:""}
    ${rows.length>size?html`<div class="row"><button ?disabled=${!start} @click=${()=>{start-=size;clear();paint();}}>Previous</button>
      ${start+1}–${start+part.length} of ${rows.length}
      <button ?disabled=${start+size>=rows.length} @click=${()=>{start+=size;clear();paint();}}>Next</button></div>`:""}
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
