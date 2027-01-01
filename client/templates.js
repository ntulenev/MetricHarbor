import {html,select,heading,all} from "./ui.js";
import {review} from "./template-review.js";
import {targetLabel} from "./goals.js";
import {parseTemplate,templateWidgets,mismatches,compatibleFields} from "./template-map.js";
import "./templates.css";
/** @import {Context,Item} from "./ui.js" */

/** @param {Context} ctx @param {Item} board */
export async function exportLayout(ctx,board){
  if(!confirm("Save the published layout of "+board.design.name+" as a reusable template?\n"+
    "Check the shared titles and targets first. Private filters and source identifiers are omitted."))return;
  const file=await ctx.api("/dashboards/"+board.id+"/template?publication="+board.revision);
  if(ctx.signal.aborted)return;
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([JSON.stringify(file,null,2)],{type:"application/json"}));
  a.download="dashboard.template.json";
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}

/** @param {Context} ctx @param {Item} [provided] */
export async function templates(ctx,provided){
  const {run,show,api,signal,project,go}=ctx;
  const cancel=()=>go("overview");
  let generation=0;
  if(provided){
    const [metrics,boards]=await Promise.all([all(api,"/metrics"),all(api,"/dashboards")]);
    if(!signal.aborted)mapping(provided,metrics,boards);
    return;
  }
  show(html`${heading("Use a template",html`<button @click=${cancel}>Cancel</button>`)}
    <section class="panel template-file">
      <h2>Choose a published layout</h2>
      <p>Map the required calculations to ${project.name}. Your observations, members and grants stay in this project.</p>
      <label>Template file<input type="file" accept=".json,application/json"
        @change=${(/** @type {Event} */ e)=>{
          const file=/** @type {HTMLInputElement} */(e.target).files?.[0];
          const ticket=++generation;
          if(file)run(async()=>{
            if(file.size>2*1024*1024)throw Error("Choose a template smaller than 2 MB.");
            const template=parseTemplate(await file.text());
            const [metrics,boards]=await Promise.all([all(api,"/metrics"),all(api,"/dashboards")]);
            if(!signal.aborted&&ticket===generation)mapping(template,metrics,boards);
          });
        }}></label>
      <small>Export a JSON template from a published dashboard. No changes are made until you create a draft.</small>
    </section>`);

  /** @param {Item} template @param {Item[]} metrics @param {Item[]} boards */
  function mapping(template,metrics,boards){
    let name=template.name;
    const widgets=templateWidgets(template);
    /** @type {Item[]} */
    const rows=template.metrics.map(()=>({metric:null,fields:[]}));
    /** @type {Item[]} */
    const choices=widgets.map(()=>({localValue:null,detail:null}));
    const links=[["","Select a published page"],...boards.flatMap(b=>b.design.pages.map(
      (/** @type {Item} */ p)=>[b.id+"/"+p.id,b.design.name+" / "+p.name]))];
    /** @param {Item} m */
    const goal=m=>m.goal?targetLabel(m.goal,m.unit):"No target";
    /** @param {Event} event */
    const value=event=>/** @type {HTMLInputElement} */(event.target).value;

    let pending=false;
    async function preview(){
      if(signal.aborted||pending)return;
      pending=true;
      const ticket=generation;
      const local=rows.map(r=>r.metric);
      const plan=structuredClone({template,name,widgets:choices,bindings:rows.map(r=>({
        id:r.metric.id,version:r.metric.version,fields:r.fields
      }))});
      draw();
      try{
        const result=await api("/dashboards/templates/preview","POST",plan,undefined,signal);
        if(!signal.aborted&&ticket===generation){
          pending=false;
          review(ctx,plan,result,local,draw);
          window.scrollTo(0,0);
          return;
        }
      }finally{
        if(pending&&!signal.aborted){pending=false;draw();}
      }
    }
    function draw(){
      if(signal.aborted)return;
      const issues=[];
      const cards=rows.map((entry,i)=>{
        const requirement=template.metrics[i];
        const metric=entry.metric;
        const errors=mismatches(requirement,metric);
        /** @type {Item[]} */
        const fields=requirement.fields;
        if(metric){
          if(fields.some((_,index)=>!entry.fields[index]))errors.push("Map every required dimension.");
          else if(new Set(entry.fields).size!==fields.length)errors.push("Choose different fields for each dimension.");
        }
        issues.push(...errors);
        return html`<section class="panel template-slot">
          <h3>${i+1} · ${requirement.name} <small>${requirement.key}</small></h3>
          <div class="slot-pair">
            <div><small>Required</small><p>${requirement.unit} · ${requirement.aggregation} · ${requirement.grain}</p>
              <p>${goal(requirement)}</p></div>
            <div @change=${(/** @type {Event} */ e)=>{
              const key=value(e);
              entry.metric=key?metrics[Number(key)]:null;
              entry.fields=fields.map(()=>null);
              draw();
            }}>
              ${select("Destination metric "+(i+1),"metric-"+i,[["","Select a local version"],...metrics.map((m,index)=>
                [String(index),m.name+" · "+m.key+" v"+m.version])],
                metric?String(metrics.indexOf(metric)):"")}
              ${metric?html`<p>${metric.unit} · ${metric.aggregation} · ${metric.schema.grain} · ${metric.schema.timeZone}</p>
                <p>${goal(metric)}</p>`:""}
            </div>
          </div>
          ${fields.map((f,index)=>html`<div class="slot-pair">
            <span>${f.name} · ${f.key} · ${f.type}</span>
            ${metric?html`<div @change=${(/** @type {Event} */ e)=>{
              entry.fields[index]=value(e)||null;draw();
            }}>${select("Map "+f.name+" · "+(i+1),"field-"+i+"-"+index,
              [["","Choose a "+f.type+" field"],...compatibleFields(metric,f).map(item=>
                [item.id,item.name+" · "+item.key+" · "+item.type])],entry.fields[index]||"")}</div>`:""}
          </div>`)}
          <small class=${errors.length?"unresolved":"mapped"}>${errors.join(" ")||"Compatible"}</small>
        </section>`;
      });
      const restrictions=widgets.map((w,i)=>{
        const choice=choices[i];
        if(!w.local&&!w.external&&w.detailPage==null)return "";
        if(w.local&&!choice.localValue)issues.push("Enter a local value.");
        if(w.external&&!choice.detail)issues.push("Choose a detail page.");
        return html`<section class="panel template-slot"><h3>${w.title}</h3>
          ${w.local?html`<label>New local value for ${w.local}<input .value=${choice.localValue||""}
            @input=${(/** @type {Event} */ e)=>{choice.localValue=value(e)||null;draw();}}></label>`:""}
          ${w.detailPage!=null?html`<p>Detail page · ${template.pages[w.detailPage].name} in the new dashboard</p>`:""}
          ${w.external?html`<div @change=${(/** @type {Event} */ e)=>{
            const [dashboard,page]=value(e).split("/");
            choice.detail=dashboard?{dashboard,page}:null;
            draw();
          }}>${select("Detail page for "+w.title,"link-"+i,links,
            choice.detail?choice.detail.dashboard+"/"+choice.detail.page:"")}</div>`:""}
        </section>`;
      });
      if(!name.trim())issues.push("Enter a dashboard name.");
      show(html`${heading("Map a template",html`<button @click=${cancel}>Cancel</button>`)}
        <fieldset class="template-options" ?disabled=${pending}>
        <section class="panel template-intro">
          <p>${template.name} → ${project.name} · ${template.pages.length} pages · ${widgets.length} widgets</p>
          <p>Choose each local version explicitly. A matching code can mean something different here.</p>
          <label>New dashboard name<input .value=${name}
            @input=${(/** @type {Event} */ e)=>{name=value(e);draw();}}></label>
        </section>
        ${cards}${restrictions}
        </fieldset>
        <div class="row template-next">
          <button class="primary" ?disabled=${pending||issues.length>0}
            @click=${()=>run(preview)}>${pending?"Loading preview…":"Preview draft"}</button>
          <strong role="status">${issues.length?issues.length+" unresolved":"All selections ready"}</strong>
        </div>`);
    }
    draw();
  }
}
