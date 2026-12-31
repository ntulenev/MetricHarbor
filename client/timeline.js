import {html,render,svg} from "lit-html";
import {labelIndices,scale} from "./timeline-scale.js";
import {isolatedPoint} from "./chart-style.js";

/** @typedef {{name:string,data:(number|null)[],color:string,slot:number}} Trace */
/** @typedef {{traces:Trace[],labels:string[],unit:string,bar:boolean,inline:boolean,
 * bands:{first:number,last:number}[],calendar:Intl.DateTimeFormat,goal?:number,whole:boolean}} Frame */

/** @type {Intl.NumberFormat|undefined} */
let compact;
let nextChart=0;
const strokes=["","M-1 1L1 -1M0 6L6 0M5 7L7 5","M0 3H6","M-1 5L1 7M0 0L6 6M5 -1L7 1"];
const patterns=["none","8 4","2 4","8 3 2 3"];
const symbols=["M-3.5 0a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0",
  "M0 -4L4 0 0 4 -4 0Z","M-3 -3H3V3H-3Z","M0 -4L4 3H-4Z"];
/** @param {number} value */
function tick(value){
  compact??=new Intl.NumberFormat("en",{notation:"compact",maximumSignificantDigits:4});
  const label=compact.format(value);
  return label.length>8||value!==0&&Number(label)===0?value.toExponential(1):label;
}

/** One path per visible series, including grouped bars. The cursor moves without
 * rebuilding the data paths and the shared scale includes both signs.
 * @param {HTMLElement} node */
export function timeline(node){
  let width=0,height=0,left=0,right=0,bottom=0,pitch=0,first=0;
  const top=30;
  const prefix="harbor-bars-"+(++nextChart)+"-";
  /** @type {Frame|undefined} */
  let frame;
  /** @type {number|undefined} */
  let selected;
  /** @type {(n:number)=>number} */
  let y=()=>0;
  /** @param {number} index */
  const x=index=>first+index*pitch;
  /** @param {number|undefined} index */
  function inspect(index){
    selected=index;
    const guide=node.querySelector(".timeline-guide");
    if(!guide||!frame)return;
    guide.setAttribute("visibility",index===undefined?"hidden":"visible");
    if(index===undefined){
      guide.querySelectorAll(".timeline-marker").forEach(point=>point.removeAttribute("visibility"));
      return;
    }
    guide.setAttribute("transform","translate("+x(index)+" 0)");
    guide.querySelectorAll(".timeline-marker").forEach((point,i)=>{
      const value=frame?.traces[i].data[index];
      point.setAttribute("visibility",value==null?"hidden":"visible");
      if(value!=null)point.setAttribute("cy",String(y(value)));
    });
  }
  /** @param {Frame} next @param {{width:number,height:number}} bounds */
  function paint(next,bounds){
    frame=next;
    const {traces,labels,calendar,unit,bar,inline}=next;
    width=bounds.width;
    height=bounds.height;
    bottom=Math.max(top+1,height-31);
    const amounts=traces.length===1?traces[0].data:traces.flatMap(s=>s.data);
    const axis=scale(next.goal==null?amounts:[...amounts,next.goal],bottom-top,next.whole);
    const ticks=axis.ticks.map(tick);
    left=Math.max(44,Math.max(...ticks.map(t=>t.length))*8+13);
    right=Math.max(left+1,width-(inline?102:12));
    const span=right-left;
    const count=labels.length;
    const centered=bar||count===1;
    pitch=span/Math.max(1,count-(centered?0:1));
    first=left+(centered?pitch/2:0);
    y=value=>top+axis.position(value);
    const zero=y(0);
    const step=Math.min(60,pitch*0.82/traces.length);
    const half=step*0.46;
    /** @param {number} index */
    const shift=index=>bar?(index-(traces.length-1)/2)*step:0;
    /** @param {Trace} series @param {number} index */
    function trace({data,color,name,slot},index){
      let path="";
      const markers=[];
      const offset=shift(index);
      for(let i=0;i<data.length;i++){
        const value=data[i];
        if(value==null)continue;
        const at=x(i)+offset;
        const position=y(value);
        if(bar){
          path+="M"+(at-half)+" "+zero+"V"+position+"h"+(2*half)+"V"+zero+"Z";
        }else{
          path+=(data[i-1]==null?"M":"L")+at+" "+position;
          if(pitch>=12||isolatedPoint(data,i))markers.push(svg`<path d=${symbols[slot]}
            transform=${"translate("+at+" "+position+")"} fill=${color} stroke="var(--panel)" stroke-width="0.7"/>`);
        }
      }
      const end=data.at(-1);
      return svg`<g data-trace=${slot}>
        <path d=${path} stroke=${bar?"none":color} stroke-width="2.5" stroke-linejoin="round"
          stroke-dasharray=${patterns[slot]} fill=${!bar?"none":slot?"url(#"+prefix+slot+")":color}/>
        ${markers}
        ${inline&&end!=null?svg`<text class="endpoint" x=${right+9} y=${y(end)+4}>${name}</text>`:""}
      </g>`;
    }
    const indices=labelIndices(Math.max(0,span-(bar?pitch:0)),count,126);
    const titleLimit=Math.max(4,Math.floor((width-20)/8));
    render(html`<svg class="timeline" width="100%" height="100%" aria-hidden="true">
      ${bar?svg`<defs>${traces.filter(t=>t.slot).map(({color,slot})=>svg`
        <pattern id=${prefix+slot} width="6" height="6" patternUnits="userSpaceOnUse">
          <rect width="6" height="6" fill=${color}/>
          <path d=${strokes[slot]} stroke="var(--panel)" stroke-width="1.25"/>
        </pattern>`)}</defs>`:""}
      <text x="8" y="13">${unit.length>titleLimit?unit.slice(0,titleLimit-1)+"…":unit}</text>
      ${axis.ticks.map((value,i)=>svg`
        <line x1=${left} x2=${right} y1=${y(value)} y2=${y(value)}
          stroke=${value===0?"var(--axis)":"var(--line)"}/>
        <text x=${left-9} y=${y(value)+4} text-anchor="end">${ticks[i]}</text>`)}
      ${next.bands.map(b=>svg`<g pointer-events="none">
        ${b.last>b.first?svg`<rect x=${x(b.first)} y=${top} width=${x(b.last)-x(b.first)}
          height=${bottom-top} fill="var(--ink)" opacity="0.09"/>`:""}
        <line class="event-line" x1=${x(b.first)} x2=${x(b.first)} y1=${top} y2=${bottom}
          stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="4 4"/>
      </g>`)}
      ${traces.map(trace)}
      ${next.goal==null?"":svg`<line class="target-rule" x1=${left} x2=${right}
        y1=${y(next.goal)} y2=${y(next.goal)} stroke="var(--ink)" stroke-width="2"
        stroke-dasharray="10 3 2 3" pointer-events="none"/>`}
      ${indices.map((i,n)=>svg`<text x=${indices.length===1?Math.max(left+36,Math.min(right-36,x(i))):x(i)} y=${bottom+22}
        text-anchor=${indices.length===1?"middle":n===0?"start":n===indices.length-1?"end":"middle"}
        >${calendar.format(new Date(labels[i]))}</text>`)}
      <g class="timeline-guide" visibility="hidden">
        <line y1=${top} y2=${bottom} stroke="var(--ink)" stroke-dasharray="4 3"/>
        ${traces.map((s,i)=>svg`<circle class="timeline-marker" cx=${shift(i)} r="4"
          fill="var(--panel)" stroke=${s.color} stroke-width="2.5"/>`)}
      </g>
    </svg>`,node);
    if(selected!==undefined)inspect(selected);
  }
  return {
    paint,
    getWidth:()=>width,
    getHeight:()=>height,
    /** @param {{width:number,height:number}} bounds */
    resize(bounds){if(frame)paint(frame,bounds);},
    dispose(){frame=undefined;render(null,node);},
    /** @param {object} axis @param {number} index */
    convertToPixel:(axis,index)=>x(index),
    /** @param {object} grid @param {number} pixel */
    convertFromPixel:(grid,pixel)=>Math.max(0,Math.min((frame?.labels.length??1)-1,(pixel-first)/pitch)),
    /** @param {object} grid @param {number[]} coords */
    containPixel:(grid,[px,py])=>px>=left&&px<=right&&py>=top&&py<=bottom,
    /** @param {{type:string,dataIndex?:number,seriesIndex?:number}} action */
    dispatchAction(action){
      if(action.type==="showTip")inspect(action.dataIndex);
      if(action.type==="hideTip")inspect(undefined);
      if(action.type==="highlight"||action.type==="downplay"){
        node.querySelectorAll("[data-trace]").forEach(group=>{
          group.setAttribute("opacity",action.type==="highlight"&&
            group.getAttribute("data-trace")!==String(action.seriesIndex)?"0.28":"1");
        });
      }
    }
  };
}
