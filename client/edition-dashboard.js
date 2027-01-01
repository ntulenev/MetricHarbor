import {html,render} from "./ui.js";
import {reading} from "./edition-table.js";
import {filters,gridOrder,reviewReadings} from "./edition-layout.js";
import {compatiblePanel} from "./report-data.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Item} item */
function descriptor(item){
  const {data,calculation:c,presentation:p}=item;
  return {
    ...p,id:item.widget,title:item.title,layout:item.layout,metricId:item.metric,
    metricVersion:data.version,interval:data.interval,groupBy:c?.groupBy,analysis:p.panel?.mode?undefined:c?.analysis,
    wholeMonths:c?.wholeMonths,comparePrevious:c?.comparePrevious
  };
}

/** @param {Item} item */
function metric(item){
  const {data,calculation}=item;
  return {id:item.metric,version:data.version,aggregation:calculation?.aggregation,
    unit:data.unit,precision:data.precision,schema:{fields:[]}};
}

/** @param {Item} item */
function values(item){
  // The plot builds its own calendar. Missing buckets are not another series.
  return {...item.data,points:item.data.points.filter((/** @type {Item} */ point)=>!point.gap)};
}

/** @param {HTMLElement} slot @param {Item[]} members @param {Context} ctx @param {AbortSignal} signal */
async function plot(slot,members,ctx,signal){
  try{
    const {fill,widgetColor}=await import("./charts.js");
    if(signal.aborted)return;
    const widgets=members.map(descriptor),metrics=members.map(metric);
    const data=Object.fromEntries(members.map(item=>[item.widget,values(item)]));
    if(widgets[0].panel?.mode){
      const {combine}=await import("./report-plot.js");
      if(signal.aborted)return;
      const panel=compatiblePanel(widgets[0].panel,widgets,metrics);
      slot.classList.add("combined-report");
      combine(slot,{...panel,help:null},widgets,data,widgetColor,signal);
      return;
    }
    await fill(slot,widgets[0],metrics[0],{...ctx,signal,explore:undefined,pin:undefined},
      {},null,0,signal,()=>{},metrics,Promise.resolve(data),undefined,true);
  }catch{
    if(!signal.aborted)render(html`<p role="status">Chart unavailable. Choose Exact values to inspect the readings.</p>`,slot);
  }
}

/** @param {Item[]} members @param {Context} ctx @param {AbortSignal} signal @param {Item} [layout] */
function card(members,ctx,signal,layout=members[0].layout){
  const node=document.createElement("div");
  const {presentation}=members[0];
  const panel=presentation.panel;
  const tabs=panel&&!panel.mode;

  node.style.gridColumn=(layout.x+1)+" / span "+layout.width;
  node.style.gridRow=(layout.y+1)+" / span "+layout.height;
  node.setAttribute("gs-h",layout.height);
  /** @type {AbortController|undefined} */
  let active;
  signal.addEventListener("abort",()=>active?.abort(),{once:true});
  /** @param {Item} item */
  function show(item){
    active?.abort();
    active=new AbortController();
    const {data}=item;
    const content=document.createElement("div");
    content.className="widget-body";
    const effective=filters(data);
    render(html`<div class=${"grid-stack-item-content"+(item.presentation.featured?" featured":"")}>
      <div class="widget-title"><span>${panel?.title||item.title}</span></div>
      ${tabs?html`<div class="row" role="group" aria-label=${panel.title}>
        ${members.map(m=>html`<button aria-pressed=${m===item} @click=${()=>show(m)}>${m.presentation.tab}</button>`)}
      </div>`:""}
      <small>${data.from} to ${data.to} (exclusive) · ${data.timeZone}
        ${panel?.mode?members.map(member=>html`<br>${member.presentation.tab} · ${filters(member.data)||"All values"}
          ${member.data.stale?" · Stale":""}`):effective?html`<br>${effective}`:""}</small>
      ${content}
      ${panel?.help?html`<small>${panel.help}</small>`:""}
    </div>`,node);
    void plot(content,tabs?[item]:members,ctx,active.signal);
  }
  show(tabs&&members.find(m=>m.presentation.tab===panel.defaultTab)||members[0]);
  return node;
}

/** @param {Item[]} items @param {Context} ctx @param {AbortSignal} signal */
function section(items,ctx,signal){
  const first=items[0].presentation;
  const grid=document.createElement("div");
  grid.className="published-grid";
  const tabs=items.filter(item=>item.presentation.tab);
  // Keep the published series order. The shared card uses the first grid position.
  const ordered=items.slice().sort(gridOrder);
  const anchor=ordered.find(item=>item.presentation.tab);
  function open(){
    if(signal.aborted||grid.childElementCount)return;
    for(const item of ordered){
      if(!item.presentation.tab)grid.append(card([item],ctx,signal));
      else if(item===anchor)grid.append(card(tabs,ctx,signal,anchor.layout));
    }
  }
  if(!first.collapsed)open();
  return html`<details class=${first.compact?"report-mode":""} ?open=${!first.collapsed}
    @toggle=${(/** @type {Event} */ e)=>{if(/** @type {HTMLDetailsElement} */(e.target).open)open();}}>
    <summary>${first.sectionName}</summary>${grid}</details>`;
}

/** @param {HTMLElement} target @param {Item[]} items @param {Context} ctx
 * @param {AbortSignal} signal @param {Map<string,number>} offsets @param {{charts:boolean}} [preference] */
export function dashboard(target,items,ctx,signal,offsets,preference={charts:true}){
  const visual=items.length>0&&items.every(item=>item.presentation);
  /** @type {AbortController|undefined} */
  let active;
  signal.addEventListener("abort",()=>active?.abort(),{once:true});
  /** @param {boolean} charts */
  function draw(charts){
    if(visual)preference.charts=charts;
    active?.abort();
    const view=active=new AbortController();
    const groups=new Map();
    if(charts)for(const item of items){
      const key=item.presentation.sectionIndex;
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(item);
    }
    render(html`${visual?html`<div role="group" aria-label="Report display" class="row">
      <button aria-pressed=${charts} @click=${()=>draw(true)}>Charts</button>
      <button aria-pressed=${!charts} @click=${()=>draw(false)}>Exact values</button>
    </div>`:html`<p>Chart settings were unavailable for this capture. Showing exact values.</p>`}
    ${charts?html`<div class="edition-grid">
      ${[...groups.keys()].sort((a,b)=>a-b).map(key=>section(groups.get(key),ctx,view.signal))}
    </div>`:reviewReadings(items).map(item=>reading(item,offsets))}`,target);
  }
  draw(visual&&preference.charts);
}
