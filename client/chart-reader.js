import {html,render} from "./ui.js";
import {targetLabel,pointGoal} from "./goals.js";
import {eventCaption} from "./event-range.js";
import {format,periodLabel} from "./series.js";
/** @import {Item} from "./ui.js" */

/** @param {HTMLElement} node @param {import("echarts/core").ECharts|ReturnType<typeof import("./timeline.js").timeline>} graph
 * @param {()=>{labels:string[],series:Item[],hidden:Set<string>,palette:string[],events:import("./event-range.js").EventSpan[]}} state
 * @param {Item} data @param {(group:string,date:string)=>any} pointFor @param {AbortSignal} signal
 * @param {(group:string,date:string)=>any} [action] @param {AbortSignal} [channel]
 * @param {string|null} [key] */
export function reader(node,graph,state,data,pointFor,signal,action,channel,key){
  let remote=false;
  /** @param {string|null} label */
  function announce(label){
    if(channel&&key)channel.dispatchEvent(new CustomEvent("inspect-bucket",{detail:{key,label,node}}));
  }
  if(channel&&key)channel.addEventListener("inspect-bucket",event=>{
    const incoming=/** @type {CustomEvent} */(event).detail;
    if(incoming.node===node||incoming.key!==key||pinned||index>=0)return;
    const {labels,series,hidden}=state();
    const at=incoming.label==null?-1:labels.indexOf(incoming.label);
    const i=series.findIndex(s=>!hidden.has(s.name)&&s.data[at]!=null);
    if(remote)graph.dispatchAction({type:"hideTip"});
    remote=at>=0&&i>=0;
    if(remote)graph.dispatchAction({type:"showTip",seriesIndex:i,dataIndex:at});
  },{signal});
  const output=/** @type {HTMLElement} */(node.nextElementSibling);
  let index=-1;
  let pinned=false;
  /** @param {number} position */
  function inspect(position){
    const {series,labels,hidden,palette,events}=state();
    const next=Math.max(0,Math.min(labels.length-1,Math.round(position)));
    if(!Number.isFinite(next)||!labels.length)return;
    if(next===index&&!output.hidden&&(!pinned||output.classList.contains("pinned")))return;
    index=next;
    const label=labels[index];
    remote=false;
    announce(label);
    const x=Number(graph.convertToPixel({xAxisIndex:0},index));
    const total=data.interval==="total";
    const column=total?label:periodLabel(label,data)+" · "+data.timeZone;
    const visible=series.map((s,i)=>({s,i})).filter(({s})=>!hidden.has(s.name));
    const matches=events.filter(e=>e.first<=index&&index<=e.last);
    const first=matches[0]?.note;
    graph.dispatchAction({type:"showTip",seriesIndex:visible[0]?.i??0,dataIndex:index});
    render(html`<b>${column}</b>
      ${data.goal?html`<b>${targetLabel(data.goal,data.unit)}</b>`:""}
      ${visible.map(({s,i})=>{
        const point=total?pointFor(label,""):pointFor(s.name,label);
        const value=point?.exactValue??s.data[index];
        const result=data.goal&&value!=null&&!point?.missingSummand?pointGoal(data.goal,String(value),data.unit):null;
        return html`<span class="reading-line">
          <span class="reading-label"><i class=${s.type==="bar"?"bar-key":"line-key"} data-series=${i} style=${"color:"+palette[i]}></i>${s.name}</span>
          <strong>${format(value,data.precision)}${!total&&value!=null?" "+data.unit:""}
            ${point?.missingSummand?html`<br>Partial sum`:""}${result?html`<br>${result[1]} · Gap ${result[2]}`:""}</strong>
          ${pinned&&action?action(total?label:s.name,total?"":label):""}
        </span>`;
      })}
      ${first?html`<span class="reading-event"><b>${eventCaption(first)}</b>
        ${first.text.length>120?first.text.slice(0,117)+"…":first.text}
        ${matches.length>1?" · +"+(matches.length-1)+" more in Chart events":""}</span>`:""}`,output);
    output.classList.toggle("pinned",pinned);
    output.classList.toggle("docked",pinned);
    output.hidden=false;
    if(pinned)return;
    if(output.offsetWidth>node.clientWidth*0.52){
      output.classList.add("docked");
      return;
    }
    const inset=4;
    const plotPadding=32;
    const top=node.offsetTop+(node.clientHeight>output.offsetHeight+plotPadding?plotPadding:inset);
    output.style.top=Math.max(0,Math.min(top,(node.parentElement?.clientHeight??node.clientHeight)-output.offsetHeight))+"px";
    // Keep endpoint labels and the inspected bucket clear when the available width permits.
    const firstTick=Number(graph.convertToPixel({xAxisIndex:0},0));
    const axisInset=Math.min(86,firstTick+12);
    const reserve=node.previousElementSibling?.hasAttribute("hidden")&&series.length>1?100:0;
    const right=node.clientWidth-output.offsetWidth-inset;
    const left=x>axisInset+output.offsetWidth+8?axisInset:
      right-reserve>x+8?right-reserve:x>output.offsetWidth+12?inset:right;
    output.style.left=Math.max(inset,left)+"px";
  }
  function clear(){
    if(index>=0)announce(null);
    pinned=false;
    index=-1;
    output.hidden=true;
    graph.dispatchAction({type:"hideTip"});
  }
  /** @param {PointerEvent|MouseEvent} e */
  function point(e){
    const {left,top}=node.getBoundingClientRect();
    const coords=[e.clientX-left,e.clientY-top];
    if(!graph.containPixel({gridIndex:0},coords))return -1;
    return Number(graph.convertFromPixel({xAxisIndex:0},coords[0]));
  }
  node.addEventListener("pointermove",e=>{
    if(pinned||e.pointerType==="touch")return;
    const pos=point(e);
    if(pos<0)clear();else inspect(pos);
  },{signal});
  node.addEventListener("pointerleave",()=>{if(!pinned)clear();},{signal});
  node.addEventListener("click",e=>{
    const pos=point(e);
    if(pos<0||(pinned&&Math.round(pos)===index)){clear();return;}
    pinned=true;
    inspect(pos);
  },{signal});
  node.addEventListener("blur",event=>{
    if(!action||!output.contains(/** @type {Node|null} */(event.relatedTarget)))clear();
  },{signal});
  output.addEventListener("keydown",event=>{
    if(event.key==="Escape"){node.focus();clear();}
  },{signal});
  node.addEventListener("focus",()=>{if(node.matches(":focus-visible"))inspect(0);},{signal});
  node.addEventListener("keydown",event=>{
    const end=state().labels.length-1;
    const next=event.key==="ArrowRight"?index+1:event.key==="ArrowLeft"?index-1:
      event.key==="Home"?0:event.key==="End"?end:null;
    if(event.key==="Escape"){clear();return;}
    if(event.key==="Enter"&&action){
      event.preventDefault();
      pinned=true;
      inspect(Math.max(0,index));
      output.querySelector("button")?.focus();
    }
    if(next===null)return;
    event.preventDefault();
    pinned=true;
    inspect(next);
  },{signal});
  /** @param {number} position */
  clear.restore=position=>{
    if(position<0)return;
    node.focus({preventScroll:true});
    pinned=true;
    inspect(position);
    node.scrollIntoView({block:"nearest"});
  };
  return clear;
}
