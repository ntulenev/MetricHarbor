import {html} from "./ui.js";
import {content} from "./story-blocks.js";
import {readingSlots} from "./page-query.js";
import {fill} from "./charts.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Context} ctx @param {Item[]} pages @param {string} start */
export function samplePages(ctx,pages,start){
  /** @param {Item} widget */
  function sample(widget){
    const l=widget.layout;
    const rect="grid-column:"+(l.x+1)+" / span "+l.width+";grid-row:"+(l.y+1)+" / span "+l.height;
    return html`<div style=${rect} gs-h=${l.height}><div class="grid-stack-item-content">
      <div class="widget-title">${widget.title}</div>
      <div class="widget-body" id=${"sample-"+widget.id}></div>
    </div></div>`;
  }
  return pages.map(p=>html`<h2>${p.name}${p.id===start?" · Start page":""}</h2>
      ${p.sections.map((/** @type {Item} */ s)=>html`<h3>${s.name}</h3>
        ${content(ctx,s,"above")}
        <div class="published-grid">${s.widgets.map(sample)}</div>
        ${content(ctx,s,"below")}`)}`);
}

/** @param {Context} ctx @param {Item} dashboard @param {Item[]} widgets
 * @param {Item[]} local @param {Item[]} readings @param {AbortSignal} signal @param {()=>void} edit */
export function fillSamples(ctx,dashboard,widgets,local,readings,signal,edit){
  const design=dashboard.design;
  const reader={...ctx,id:dashboard.id,page:"design",signal,me:{...ctx.me,preview:true},
    project:{...ctx.project,role:"viewer"}};
  const combined=Object.fromEntries(readingSlots(widgets).map((w,i)=>[w.id,readings[i]]));
  for(const w of widgets){
    const target=document.getElementById("sample-"+w.id);
    const metric=local.find(m=>m.id===w.metricId&&m.version===w.metricVersion);
    const series=combined[w.id];
    if(target&&metric&&series)void fill(target,w,metric,reader,series,design,dashboard.revision,signal,
      edit,local,Promise.resolve(combined));
  }
}
