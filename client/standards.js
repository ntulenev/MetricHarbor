import {html,heading,all} from "./ui.js";
import {exportStandard} from "./export-standard.js";
import {standard} from "./project-standard.js";
import {changes} from "./standard-changes.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Context} ctx */
export async function standards(ctx){
  if(ctx.project.role!=="admin"||ctx.project.archived)return;
  const exporter=await exportStandard(ctx);
  const title=heading("Project standards",html`<button @click=${ctx.refresh}>Project setup</button>`);
  /** @type {Item|undefined} */
  let kit;
  let generation=0;
  let busy=false;
  /** @type {string[]} */
  const log=[];
  const target=ctx.project.name+" /"+ctx.project.slug;
  async function inspect(){
    const token=++generation;
    if(!kit)return;
    const [schemas,metrics]=await Promise.all([all(ctx.api,"/datasets"),all(ctx.api,"/metrics")]);
    if(token!==generation||ctx.signal.aborted)return;
    const diff=changes(kit,schemas,metrics);
    /** @param {Item} row @param {boolean} metric */
    async function apply(row,metric){
      if(busy||ctx.signal.aborted||token!==generation)return;
      if(!confirm(row.state+" · "+row.spec.key+" in "+target+"?"))return;
      busy=true;
      try{
        const data=metric?{...row.spec,datasetId:row.source.id,owner:row.current?.owner||ctx.me.name||"Project lead"}:row.spec;
        const path=metric?"/metrics"+(row.current?"/"+row.spec.key:""):"/datasets";
        const result=await ctx.api(path,row.current?"PATCH":"POST",data,row.current?.version);
        log.push(row.spec.key+" · v"+result.version);
        await inspect();
      }finally{busy=false;}
    }
    /** @param {Item} row @param {boolean} metric */
    function difference(row,metric){
      return html`<section class="panel work-form">
        <div class="row"><strong>${row.spec.name} · ${row.spec.key}</strong>
          <span>${row.state} ${metric?" · source v"+row.pin+" · "+row.dataset:""}</span>
          ${row.current?html`<small>Local v${row.current.version}</small>`:""}
        </div>
        ${row.versionMismatch?html`<p><strong>Same definition, different local version.</strong>
          Portfolio keeps local v${row.current.version} and source v${row.pin} separate.
          Review the published versions before comparing projects.</p>`:""}
        ${row.state==="Conflict"?html`<p>Resolve the local schema or dataset conflict before continuing.
          Existing data and definitions will stay in place.</p>`:""}
        <details><summary>Compare definitions</summary>
          ${row.before?html`<h4>Local</h4><pre style="white-space:pre-wrap;overflow-wrap:anywhere">${JSON.stringify(row.before,null,2)}</pre>`:""}
          <h4>Proposed</h4><pre style="white-space:pre-wrap;overflow-wrap:anywhere">${JSON.stringify(row.spec,null,2)}</pre>
        </details>
        ${["Create","New version"].includes(row.state)?html`<div><button
          @click=${()=>ctx.run(()=>apply(row,metric))}>${row.state} · ${row.spec.key}</button></div>`:""}
      </section>`;
    }
    ctx.show(html`${title}
      <section class="panel work-form">
        <h2>${kit.name} · v${kit.version}</h2><strong>Destination · ${target}</strong>
        <p>${diff.calculations.filter(m=>m.state==="Matched"&&!m.versionMismatch).length} of ${diff.calculations.length}
          metric definitions and versions match. Portfolio also checks published data and coverage.</p>
        <p>Review and apply one item at a time. Existing dashboards keep their pinned versions.
          Reopen the same file to resume. Check Audit log for recorded changes.</p>
        <div class="row"><button @click=${()=>ctx.run(inspect)}>Refresh comparison</button>
          <button @click=${()=>ctx.run(()=>standards(ctx))}>Choose another standard</button>
          <button @click=${()=>ctx.go("audit")}>Audit log</button></div>
        <output>${log.length?"Applied here · "+log.join(", "):"No changes in this review"}</output>
      </section>
      <h2>Datasets</h2>${diff.schemas.map(s=>difference(s,false))}
      <h2>Calculations</h2>${diff.calculations.map(m=>difference(m,true))}
      <h2>Layouts</h2>
      ${kit.layouts.map((/** @type {Item} */ entry)=>html`<section class="panel row">
        <strong>${entry.template.name} · r${entry.publication}</strong>
        <button @click=${()=>ctx.run(async()=>{
          if(busy)return;
          const {templates}=await import("./templates.js");
          await templates(ctx,entry.template);
        })}>Map layout to local metrics</button></section>`)}`);
  }
  ctx.show(html`${title}<p>Destination · ${target}</p>${exporter}
    <section class="panel work-form"><h2>Review a standard</h2>
      <p>Choose a trusted JSON file. Nothing changes until you confirm an individual action in this project.</p>
      <label>Project standard file<input type="file" accept=".json,application/json"
        @change=${(/** @type {Event} */ event)=>{
          const file=/** @type {HTMLInputElement} */(event.target).files?.[0];
          const ticket=++generation;
          if(file)ctx.run(async()=>{
            if(file.size>2*1024*1024)throw Error("Choose a standard under 2 MB.");
            const parsed=standard(JSON.parse(await file.text()));
            if(ticket!==generation||ctx.signal.aborted)return;
            kit=parsed;
            await inspect();
          });
        }}></label>
    </section>`);
}
