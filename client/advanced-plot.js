import {html,svg} from "lit-html";
import {timeTick} from "./series.js";
import {scale,labelIndices} from "./timeline-scale.js";
import {intensity,stack} from "./advanced-series.js";
import {eventBands} from "./event-range.js";
/** @import {Item} from "./ui.js" */

const short=new Intl.NumberFormat("en",{notation:"compact",maximumSignificantDigits:3});
/** @param {number} value */
function tick(value){
  const label=short.format(value);
  return label.length>7||Number(label)===0&&value!==0?value.toExponential(1):label;
}

/** @param {Item} frame @param {number} span */
function dateTicks(frame,span){
  const {labels,interval,spansYears}=frame;
  const wide=interval==="hour"&&spansYears;
  const padding=wide?58:42;
  const indices=labelIndices(Math.max(0,span-padding*2),labels.length,padding*2+16);
  /** @param {number} x */
  const clamp=x=>Math.max(padding,Math.min(frame.width-padding,x));
  /** @param {number} i */
  const label=i=>timeTick(labels[i],interval,spansYears);
  return {indices,clamp,label};
}

/** @param {Item} frame */
function heatmap(frame){
  const {width,rows,labels,prefix,events,domain}=frame;
  const left=Math.round(Math.max(32,Math.min(132,width*.29)));
  const span=width-left-8,pitch=span/labels.length;
  const top=10,height=Math.max(26,Math.min(42,Math.floor(160/rows.length))),bottom=top+height*rows.length;
  const {indices,clamp,label}=dateTicks(frame,span);
  const clip=Math.max(0,Math.floor((left-36)/7));
  return {left,span,top,bottom,graphic:html`<svg width="100%" height=${bottom+28} aria-hidden="true">
    <defs><pattern id=${prefix+"empty"} width="7" height="7" patternUnits="userSpaceOnUse">
      <path d="M0 7L7 0" stroke="var(--muted)" stroke-opacity=".6"/>
    </pattern><clipPath id=${prefix+"name"}><rect width=${left-4} height=${height}/></clipPath></defs>
    ${rows.map((/** @type {Item} */ row,/** @type {number} */ j)=>svg`<g transform=${"translate(0 "+(top+j*height)+")"}>
      <text clip-path=${"url(#"+prefix+"name)"} x="1" y=${height/2+4}>${row.slot+1}${clip>2?" · "+(row.name.length>clip?row.name.slice(0,clip-1)+"…":row.name):""}</text>
      ${row.values.map((/** @type {number|null} */ value,/** @type {number} */ i)=>{
        const strength=intensity(value,domain.extent);
        const x=left+pitch*i;
        return svg`<rect x=${x+1} y="1" rx="2" width=${Math.max(1,pitch-2)} height=${height-2}
          fill=${strength==null?"url(#"+prefix+"empty)":strength===0?"var(--line)":
            strength>0?"var(--chart-line)":"var(--chart-coral)"} fill-opacity=${Math.abs(strength||1)}/>
          ${strength===0?svg`<circle cx=${x+pitch/2} cy=${height/2} r="2" fill="var(--ink)"/>`:""}
          ${strength!=null&&strength<0?svg`<line x1=${x+pitch*.28} x2=${x+pitch*.72}
            y1=${height/2} y2=${height/2} stroke=${strength<-.65?"var(--panel)":"var(--ink)"} stroke-width="2"/>`:""}`;
      })}
    </g>`)}
    ${eventBands(events).map(b=>svg`<rect x=${left+pitch*b.first} y="1"
      width=${Math.max(2,pitch*(b.last-b.first+1)-1)} height="5" fill="var(--ink)"/>`)}
    ${indices.map(i=>svg`<text x=${clamp(left+pitch*(i+.5))}
      y=${bottom+19} text-anchor="middle">${label(i)}</text>`)}
    <rect class="bucket-cursor" width=${pitch} height=${height} y=${top}
      fill="none" stroke="var(--ink)" stroke-width="2" visibility="hidden"/>
  </svg>`};
}

/** @param {Item} frame */
function dualAxis(frame){
  const {width,rows,labels,events,axes}=frame;
  const left=width<220?55:66,span=width-left*2,pitch=span/labels.length;
  const top=30,bottom=174,height=bottom-top;
  /** @param {number} i */
  const x=i=>left+pitch*(i+.5);
  const {indices,clamp,label}=dateTicks(frame,span);
  const layers=rows.map((/** @type {Item} */ row)=>{
    const axis=axes[row.slot],right=row.slot===1;
    /** @param {number} n */
    const y=n=>top+height*axis.position(n);
    const anchor=right?"start":"end",edge=right?left+span+5:left-5;
    const values=/** @type {(number|null)[]} */(row.values);
    const line=values.map((n,i)=>n==null?"":(values[i-1]==null?"M":"L")+x(i)+" "+y(n)).join(" ");
    return svg`<g>
      <text x=${edge} y="14" text-anchor=${anchor} font-weight="bold">${right?"Right":"Left"}</text>
      ${axis.ticks.map((/** @type {number} */ n)=>svg`<text x=${edge} y=${y(n)+4}
        text-anchor=${anchor}>${tick(n)}</text>`)}
      <path d=${line} fill="none" stroke=${row.color} stroke-width="2.5"
        stroke-dasharray=${right?"6 4":"none"} stroke-linejoin="round"/>
      ${values.map((n,i)=>n==null?"":right?
        svg`<rect x=${x(i)-3} y=${y(n)-3} width="6" height="6" fill="none" stroke=${row.color} stroke-width="2"/>`:
        svg`<circle cx=${x(i)} cy=${y(n)} r="2.7" fill=${row.color} stroke="var(--panel)"/>`)}
    </g>`;
  });
  return {left,span,top,bottom,graphic:html`<svg width="100%" height="204" aria-hidden="true">
    ${axes[0].ticks.map((/** @type {number} */ value)=>{
      const y=top+height*axes[0].position(value);
      return svg`<line x1=${left} x2=${left+span} y1=${y} y2=${y} stroke=${value===0?"var(--axis)":"var(--line)"}/>`;
    })}
    ${layers}
    ${eventBands(events).map(b=>svg`<rect x=${left+pitch*b.first} y="10"
      width=${Math.max(2,pitch*(b.last-b.first+1)-1)} height="5" fill="var(--ink)"/>`)}
    ${indices.map(i=>svg`<text x=${clamp(x(i))} y="197" text-anchor="middle">${label(i)}</text>`)}
    <rect class="bucket-cursor" width=${pitch} height=${height} y=${top}
      fill="var(--ink)" fill-opacity=".08" stroke="var(--ink)" visibility="hidden"/>
  </svg>`};
}

/** @param {Item} frame */
export function plot(frame){
  if(frame.axes)return dualAxis(frame);
  if(frame.domain)return heatmap(frame);
  const {width,rows,labels,prefix,events}=frame;
  const left=65,right=12,top=10,bottom=153;
  const span=Math.max(1,width-left-right),pitch=span/labels.length;
  /** @param {number} i */
  const x=i=>left+pitch*(i+.5);
  /** @param {number} i */
  const column=i=>rows.map((/** @type {Item} */ r)=>r.values[i]);
  const stacks=Array.from({length:labels.length},(_,i)=>stack(column(i)));
  const axis=scale(stacks.flatMap(s=>[s.negative,s.positive]),bottom-top,frame.whole);
  /** @param {number} n */
  const y=n=>top+axis.position(n);
  const size=Math.max(1,Math.min(52,pitch*.78));
  const {indices,clamp,label}=dateTicks(frame,span);
  const marks=stacks.map((bar,i)=>svg`<g>
    ${bar.segments.map((seg,j)=>!seg||seg.end===seg.base?"":svg`<rect
      x=${x(i)-size/2} width=${size} y=${Math.min(y(seg.base),y(seg.end))}
      height=${Math.abs(y(seg.base)-y(seg.end))} fill=${"url(#"+prefix+rows[j].slot+")"}
      stroke="var(--panel)" stroke-width=".6"/>`)}
    ${!bar.complete?svg`<path d=${"M"+(x(i)-3)+" "+(bottom+5)+"h6"} stroke="var(--ink)" stroke-width="2"/>`:""}
    ${bar.complete&&bar.positive===0&&bar.negative===0?svg`<circle cx=${x(i)} cy=${y(0)} r="2.5" fill="var(--ink)"/>`:""}
  </g>`);
  return {left,span,top,bottom,graphic:html`<svg width="100%" height="184" aria-hidden="true">
    <defs>${rows.map((/** @type {Item} */ row)=>svg`<pattern id=${prefix+row.slot}
      patternUnits="userSpaceOnUse" width="7" height="7">
      <rect width="7" height="7" fill=${row.color}/>
      <path d=${["","M0 7L7 0","M0 3H7","M0 0L7 7","M3 0V7","M0 3H7M3 0V7"][row.slot]}
        stroke="var(--panel)" stroke-opacity=".62" stroke-width="1.25"/></pattern>`)}</defs>
    ${axis.ticks.map(value=>svg`<line x1=${left} x2=${left+span} y1=${y(value)} y2=${y(value)}
        stroke=${value===0?"var(--axis)":"var(--line)"}/>
      <text x=${left-6} y=${y(value)+4} text-anchor="end">${tick(value)}</text>`)}
    ${marks}
    ${eventBands(events).map(b=>svg`<rect x=${left+pitch*b.first} y="1"
      width=${Math.max(2,pitch*(b.last-b.first+1)-1)} height="5" fill="var(--ink)"/>`)}
    ${indices.map(i=>svg`<text x=${clamp(x(i))} y="177"
      text-anchor="middle">${label(i)}</text>`)}
    <rect class="bucket-cursor" width=${pitch} height=${bottom-top} y=${top}
      fill="var(--ink)" fill-opacity=".08" stroke="var(--ink)" visibility="hidden"/>
  </svg>`};
}
