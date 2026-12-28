import {html,render,svg} from "lit-html";
import {labelIndices,scale} from "./timeline-scale.js";

/** @typedef {{values:(number|null)[],labels:string[],unit:string,bar:boolean,
 * color:string,calendar:Intl.DateTimeFormat}} Frame */

const compact=new Intl.NumberFormat("en",{notation:"compact",maximumSignificantDigits:4});
/** @param {number} value */
function tick(value){
  const label=compact.format(value);
  return label.length>8||value!==0&&Number(label)===0?value.toExponential(1):label;
}

/** Single-series timelines use one path for all bars or contiguous segments. The
 * cursor moves independently so reading a point never rebuilds the plot.
 * @param {HTMLElement} node */
export function timeline(node){
  let width=0,height=0,left=0,right=0,bottom=0,pitch=0,first=0;
  const top=30;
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
    const point=node.querySelector(".timeline-marker");
    if(!guide||!point||!frame)return;
    const value=index===undefined?null:frame.values[index];
    guide.setAttribute("visibility",index===undefined?"hidden":"visible");
    point.setAttribute("visibility",value==null?"hidden":"visible");
    if(index===undefined)return;
    guide.setAttribute("transform","translate("+x(index)+" 0)");
    if(value!=null)point.setAttribute("cy",String(y(value)));
  }
  /** @param {Frame} next */
  function paint(next){
    frame=next;
    const {values,labels,color,calendar,unit,bar}=next;
    width=node.clientWidth;
    height=node.clientHeight;
    bottom=Math.max(top+1,height-31);
    const axis=scale(values,bottom-top);
    const ticks=axis.ticks.map(tick);
    left=Math.max(44,Math.max(...ticks.map(t=>t.length))*8+13);
    right=Math.max(left+1,width-12);
    const span=right-left;
    const count=values.length;
    const centered=bar||count===1;
    pitch=span/Math.max(1,count-(centered?0:1));
    first=left+(centered?pitch/2:0);
    y=value=>top+axis.position(value);
    const zero=y(0);
    const half=Math.min(28,pitch*0.36);
    let path="";
    /** @type {number[]} */
    const markers=[];
    for(const [i,value] of values.entries()){
      if(value==null)continue;
      const at=x(i);
      if(bar){
        path+="M"+(at-half)+" "+zero+"V"+y(value)+"h"+(2*half)+"V"+zero+"Z";
      }else{
        path+=(values[i-1]==null?"M":"L")+at+" "+y(value);
        if(pitch>=12||values[i-1]==null&&values[i+1]==null)markers.push(i);
      }
    }
    const indices=labelIndices(Math.max(0,span-(bar?pitch:0)),count,126);
    const titleLimit=Math.max(4,Math.floor((width-20)/8));
    render(html`<svg class="timeline" width="100%" height="100%" aria-hidden="true">
      <text x="8" y="13">${unit.length>titleLimit?unit.slice(0,titleLimit-1)+"…":unit}</text>
      ${axis.ticks.map((value,i)=>svg`
        <line x1=${left} x2=${right} y1=${y(value)} y2=${y(value)}
          stroke=${value===0?"var(--axis)":"var(--line)"}/>
        <text x=${left-9} y=${y(value)+4} text-anchor="end">${ticks[i]}</text>`)}
      <path d=${path} stroke=${bar?"none":color} stroke-width="2.5" stroke-linejoin="round"
        fill=${bar?color:"none"}/>
      ${markers.map(i=>svg`<circle cx=${x(i)} cy=${y(Number(values[i]))} r="3" fill="var(--panel)"
        stroke=${color} stroke-width="2"/>`)}
      ${indices.map((i,n)=>svg`<text x=${indices.length===1?Math.max(left+36,Math.min(right-36,x(i))):x(i)} y=${bottom+22}
        text-anchor=${indices.length===1?"middle":n===0?"start":n===indices.length-1?"end":"middle"}
        >${calendar.format(new Date(labels[i]))}</text>`)}
      <g class="timeline-guide" visibility="hidden">
        <line y1=${top} y2=${bottom} stroke="var(--ink)" stroke-dasharray="4 3"/>
        <circle class="timeline-marker" r="4" fill="var(--panel)" stroke=${color} stroke-width="2.5"/>
      </g>
    </svg>`,node);
    if(selected!==undefined)inspect(selected);
  }
  return {
    paint,
    getWidth:()=>width,
    getHeight:()=>height,
    resize(){if(frame)paint(frame);},
    dispose(){frame=undefined;render(null,node);},
    /** @param {object} axis @param {number} index */
    convertToPixel:(axis,index)=>x(index),
    /** @param {object} axis @param {number} pixel */
    convertFromPixel:(axis,pixel)=>Math.max(0,Math.min((frame?.values.length??1)-1,(pixel-first)/pitch)),
    /** @param {object} grid @param {number[]} coords */
    containPixel:(grid,[px,py])=>px>=left&&px<=right&&py>=top&&py<=bottom,
    /** @param {{type:string,dataIndex?:number,seriesIndex?:number}} action */
    dispatchAction(action){
      if(action.type==="showTip")inspect(action.dataIndex);
      if(action.type==="hideTip")inspect(undefined);
    }
  };
}
