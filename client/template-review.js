import {html,heading} from "./ui.js";
import {fill} from "./charts.js";
import {targetLabel} from "./goals.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Context} ctx @param {Item} plan @param {Item} result @param {Item[]} local
 * @param {()=>void} edit */
export function review(ctx,plan,result,local,edit){
  const {show,run,go,api}=ctx;
  const {dashboard,readings,existing}=result;
  const design=dashboard.design;
  const cancel=()=>go("overview");
  if(existing){
    show(html`${heading("Template already applied")}
      <div class="panel"><h2>${design.name}</h2>
      <p>This project already has a dashboard for this template. Your saved edits are unchanged.</p>
      <div class="row"><button class="primary" @click=${()=>go("design/"+dashboard.id)}>Open existing draft</button>
        <button @click=${cancel}>Back to dashboards</button></div></div>`);
    return;
  }
  const life=new AbortController();
  const signal=AbortSignal.any([ctx.signal,life.signal]);
  const reader={...ctx,id:dashboard.id,page:"design",signal,me:{...ctx.me,preview:true},
    project:{...ctx.project,role:"viewer"}};
  /** @type {Item[]} */
  const pages=design.pages;
  /** @type {Item[]} */
  const widgets=pages.flatMap(p=>p.sections.flatMap((/** @type {Item} */ s)=>s.widgets));
  const destination=result.anonymousViewer?"Everyone, including anonymous visitors":"Project members";
  /** @param {Item} metric */
  const goal=metric=>metric.goal?targetLabel(metric.goal,metric.unit):"No target";
  /** @param {Item} widget */
  function sample(widget){
    const l=widget.layout;
    const rect="grid-column:"+(l.x+1)+" / span "+l.width+";grid-row:"+(l.y+1)+" / span "+l.height;
    return html`<div style=${rect} gs-h=${l.height}><div class="grid-stack-item-content">
      <div class="widget-title">${widget.title}</div>
      <div class="widget-body" id=${"sample-"+widget.id}></div>
    </div></div>`;
  }
  let saving=false;
  async function apply(){
    if(signal.aborted||saving)return;
    saving=true;
    const actions=/** @type {HTMLFieldSetElement} */(document.querySelector(".template-commit"));
    actions.disabled=true;
    try{
      const saved=await api("/dashboards/templates/apply","POST",plan,result.audienceRevision,signal);
      if(!signal.aborted){
        if(saved.existing)review(ctx,plan,saved,local,edit);
        else go("design/"+saved.dashboard.id);
        life.abort();
      }
    }finally{
      saving=false;
      actions.disabled=false;
    }
  }
  show(html`${heading("Review draft")}
    <section class="panel template-review">
      <h2>${design.name} · ${ctx.project.name}</h2>
      <p>Pages · ${pages.length} &nbsp; Widgets · ${widgets.length} &nbsp; Pinned metric versions · ${local.length}</p>
      <p>Creates a separate draft with new identifiers. Existing dashboards and observations stay unchanged.</p>
      <ul>${local.map((m,i)=>{
        const original=plan.template.metrics[i];
        return html`<li>${original.name} → <strong>${m.name} v${m.version}</strong>
          · ${m.aggregation} · ${m.unit} · ${m.schema.grain}
          ${original.fields.map((/** @type {Item} */ f,/** @type {number} */ j)=>html`<div>${f.name} (${f.type}) →
            ${m.schema.fields.find((/** @type {Item} */ target)=>target.id===plan.bindings[i].fields[j]).name}</div>`)}
          ${original.goal||m.goal?html`<div>Target · ${goal(original)} → ${goal(m)}</div>`:""}</li>`;
      })}</ul>
      ${widgets.filter(w=>w.localField||w.detail||w.from).map(w=>html`<p><b>${w.title}</b>
        ${w.localField?" · New restriction = "+w.localValue:""}
        ${w.from?" · Fixed "+w.from+" until "+w.to:""}
        ${w.detail?html` · Opens ${w.detail.dashboard===dashboard.id?
          pages.find(p=>p.id===w.detail.page)?.name:html`<a href=${"#"+ctx.project.id+"/overview/"+w.detail.dashboard+"/"+w.detail.page}
          target="_blank" rel="noopener">linked publication</a>`}`:""}</p>`)}
      <p><strong>Audience after publication</strong> · ${destination}. Creating the draft does not publish it.</p>
      <fieldset class="row template-commit">
        <button class="primary" @click=${()=>run(apply)}>Create draft</button>
        <button @click=${()=>{life.abort();edit();}}>Change mapping</button>
        <button @click=${cancel}>Cancel</button>
      </fieldset>
    </section>
    ${pages.map(p=>html`<h2>${p.name}${p.id===design.start?" · Start page":""}</h2>
      ${p.sections.map((/** @type {Item} */ s)=>html`<h3>${s.name}</h3>
        <div class="published-grid">${s.widgets.map(sample)}</div>`)}`)}`);
  for(const [index,w] of widgets.entries()){
    const target=document.getElementById("sample-"+w.id);
    const metric=local.find(m=>m.id===w.metricId&&m.version===w.metricVersion);
    const series=readings[index];
    if(target&&metric&&series)void fill(target,w,metric,reader,series,design,dashboard.revision,signal,
      edit,local,Promise.resolve({[w.id]:series}));
  }
}
