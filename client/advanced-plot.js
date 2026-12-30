import {html,svg} from "lit-html";
import {scale,labelIndices} from "./timeline-scale.js";
import {stack} from "./advanced-series.js";
import {eventBands} from "./event-range.js";
/** @import {Item} from "./ui.js" */

const short=new Intl.NumberFormat("en",{notation:"compact",maximumSignificantDigits:3});
/** @param {number} value */
function tick(value){
  const label=short.format(value);
  return label.length>7||Number(label)===0&&value!==0?value.toExponential(1):label;
}

/** @param {Item} frame */
export function plot(frame){
  const {width,rows,labels,prefix,events}=frame;
  const left=65,right=12,top=10,bottom=153;
  const span=Math.max(1,width-left-right),pitch=span/labels.length;
  /** @param {number} i */
  const x=i=>left+pitch*(i+.5);
  /** @param {number} i */
  const column=i=>rows.map((/** @type {Item} */ r)=>r.values[i]);
  const stacks=Array.from({length:labels.length},(_,i)=>stack(column(i)));
  const axis=scale(stacks.flatMap(s=>[s.negative,s.positive]),bottom-top);
  /** @param {number} n */
  const y=n=>top+axis.position(n);
  const size=Math.max(1,Math.min(52,pitch*.78));
  const indices=labelIndices(Math.max(0,span-78),labels.length,96);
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
      width=${Math.max(2,pitch*(b.last-b.first))} height="5" fill="var(--ink)"/>`)}
    ${indices.map(i=>svg`<text x=${Math.max(left+28,Math.min(left+span-30,x(i)))} y="177"
      text-anchor="middle">${labels[i].length>10?labels[i].slice(5):labels[i].slice(5,10)}</text>`)}
    <rect class="bucket-cursor" width=${pitch} height=${bottom-top} y=${top}
      fill="var(--ink)" fill-opacity=".08" stroke="var(--ink)" visibility="hidden"/>
  </svg>`};
}
