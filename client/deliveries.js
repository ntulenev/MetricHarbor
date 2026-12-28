import {html,field,heading,select,submit,table,all,date} from "./ui.js";
import {download,identity,parseCsv,mapDelivery} from "./csv.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Context} ctx */
export async function deliveries(ctx) {
  const panel=await ctx.api("/workspace/migration-panel");
  const datasets=(await all(ctx.api,"/datasets")).filter(s=>!s.archived);
  const admin=ctx.project.role==="admin";
  const active=!ctx.project.archived;
  const jobs=/** @type {Item[]} */(panel.jobs);
  const choices=datasets.map(d=>[d.id,d.name+" · v"+d.version]);
  /** @param {string} command @param {Item} values @param {string} [key] */
  const post=(command,values,key=crypto.randomUUID().toString())=>
    ctx.api("/workspace/"+command+"/"+key,"POST",values);
  /** @param {Item} job @param {string} action @param {string} label */
  function action(job,action,label) {
    return html`<button @click=${()=>ctx.run(async()=>{
      if(action==="compare"){
        await post(action,{job:job.id});ctx.refresh();return;
      }
      if(action==="abandon"&&!confirm("Close this review? The replacement stays separate for inspection. Start again with a new empty dataset."))return;
        if(action==="cancel-upload"&&!confirm("Discard the staged rows? Existing data stays in place."))return;
      if(action==="apply-file"&&!confirm("Apply all validated rows to the selected destination?"))return;
      await post(action,{job:job.id});ctx.refresh();
    })}>${label}</button>`;
  }
  /** @param {Item} job */
  function summary(job){
    const target=datasets.find(d=>d.id===job.options.target);
    return html`<div class="panel work-form">
      <div><small>${date(job.updated_at)} · ${job.operation} · ${job.stage}</small>
      <h2>${target?.name||"Retired destination"}</h2></div>
      <progress max="100" value=${job.progress} aria-label="Upload progress"></progress>
      <span>${job.progress}% · ${job.options.count} rows · ${job.result.loaded??job.options.count} processed</span>
      ${active?html`<div class="row">
        ${job.stage==="staging"?action(job,"pause-upload","Pause"):""}
        ${job.stage==="paused"?action(job,"resume-upload","Resume"):""}
        ${["staging","paused","ready"].includes(job.stage)?action(job,"cancel-upload","Cancel upload"):""}
        ${job.stage==="ready"?action(job,"apply-file","Apply validated rows"):""}
        ${admin&&["staged","compared"].includes(job.stage)?action(job,"abandon","Abandon migration"):""}
      ${job.stage==="staged"&&admin?action(job,"compare","Compare sources"):""}
      </div>`:""}
      ${job.stage==="staging"?html`<p>To resume, choose the same file and mapping below.</p>`:""}
      ${["compared","live"].includes(job.stage)?comparison(job):""}
    </div>`;
  }
  /** @param {Item} job */
  function comparison(job){
    const {source,target}=job.result;
    const keys=new Set([...Object.keys(source.totals||{}),...Object.keys(target.totals||{})]);
    const reverse=job.stage==="live";
    const blocked=job.result.differences!==0;
    return html`<p role="status">${blocked?
      "Switch blocked · "+(job.result.differences??"Unknown")+" unmatched rows. Reconcile all source fields and timestamps.":
      "Every original row and value matches. Review the additional fields before switching."}</p>
      ${table(["Measure","Original","Replacement"],[
      ["Rows",source.rows,target.rows],["First",source.first,target.first],["Last",source.last,target.last],
      ...Array.from(keys,k=>[k,source.totals?.[k]??"—",target.totals?.[k]??"—"])])}
      <details><summary>Group counts · up to 200 per source</summary>
      ${[source,target].map(s=>table(["Field","Group","Rows"],s.groups.map((/** @type {Item} */ g)=>
        [g.field,g.value===null?"Missing":g.value===""?"Empty text":g.value,g.n])))}</details>
      <p>${ctx.project.anonymousViewer?"Includes public dashboards.":"Private project."}
        Pause writers before backup and keep them paused through reversal tests. Scoped integrations need new grants after the switch. New grants end automatic rollback. All matching published dashboards and latest metrics will move together.
        New data, permission changes and open drafts can block the switch.</p>
      ${admin&&active&&(reverse||!blocked)?html`<form class="work-form" @submit=${submit(ctx,async values=>{
        if(!confirm(reverse?"Return all affected publications to their original source?":
          "Publish the replacement for every affected dashboard?"))return;
        await post(reverse?"rollback":"cutover",{job:job.id,reason:values.reason});
        ctx.refresh();
      })}>${field("Reason and expected differences","reason")}
      <button class="primary">${reverse?"Return to original source":"Switch publications"}</button></form>`:""}`;
  }
  /** @param {Item} schema @param {string} source @param {string} text @param {string} delimiter */
  function mapping(schema,source,text,delimiter,previous=/** @type {Item|undefined} */(undefined)){
    const file=parseCsv(text,delimiter);
    const saved=previous??panel.templates.find((/** @type {Item} */ t)=>t.dataset_id===schema.id&&t.schema_version===schema.version)?.settings;
    const columns=file.headers.map((v,i)=>[String(i),v]);
    const choice=(/** @type {string} */ name,/** @type {string} */ code)=>{
      const index=file.headers.indexOf(saved?.[name]??code);return index>=0?String(index):"";
    };
    ctx.guard(()=>confirm("Leave the delivery preview? Saved checkpoints are retained."));
    const back=()=>{ctx.guard(()=>true);ctx.refresh();};
    ctx.show(html`${heading("Map file columns")}
      <p>${file.rows.length} rows · ${schema.name} · schema ${schema.version} · ${schema.timeZone} · ${schema.grain}</p>
      <form class="panel work-form" @submit=${submit(ctx,async d=>{
        const mapped=mapDelivery(file,schema,d);
        const settings=Object.fromEntries(Object.entries(d).map(([k,v])=>[k,k==="time"||k.startsWith("col-")?
          v===""?"":file.headers[Number(v)]:v]));
        await preview(schema,source,mapped,settings,()=>mapping(schema,source,text,delimiter,settings));
      })}>
        <div class="work-fields">
        ${select("Observation timestamp","time",[["","Choose timestamp"],...columns],choice("time","observedAt"))}
        ${select("Timestamp format","format",schema.grain==="day"&&schema.timeZone!=="UTC"?[["iso","Local midnight with explicit offset"]]:[["iso","ISO with Z or UTC offset"],["date","YYYY-MM-DD at UTC midnight"]],saved?.format)}
        ${select("Decimal separator","decimal",[[".","Point"],[",","Comma"]],saved?.decimal)}
        ${field("Missing value marker","nullText",saved?.nullText??"NULL","text",false)}
        ${schema.fields.map((/** @type {Item} */ f)=>select(f.name+" · "+f.type+(f.keyPart?" · key":f.required?" · required":""),
          "col-"+f.id,[["","Unmapped"],...columns],choice("col-"+f.id,f.key)))}
        </div><small>Use explicit offsets for repeated hours. Text preserves leading zeroes. Unmapped optional columns become missing.</small>
        <div class="row"><button type="button" @click=${back}>Cancel</button><button class="primary">Validate file</button></div>
      </form>`);
  }
  /** @param {Item} schema @param {string} source @param {Item} mapped @param {Item} settings @param {()=>void} back */
  async function preview(schema,source,mapped,settings,back){
    const target=schema.id,base={target,schema:schema.version};
    const totals={inserted:0,changed:0,unchanged:0};
    const errors=mapped.errors;
    const batchSize=250;
    /** @type {Item[]} */
    const chunks=[];
    /** @type {string[]} */
    const hashes=[];
    let stamp;
    const file=await identity(JSON.stringify([base,source,mapped.rows]));
    for(let start=0;start<mapped.rows.length;){
      const at=start;
      let rows=mapped.rows.slice(start,start+batchSize);
      const encoder=new TextEncoder();
      while(rows.length>1&&encoder.encode(JSON.stringify(rows)).length>1800000)
        rows=rows.slice(0,Math.ceil(rows.length/2));
      start+=rows.length;
      const data={...base,rows};
      chunks.push(data);
      try{
        const result=await post("inspect",data);
        if(stamp&&JSON.stringify(stamp)!==JSON.stringify(result.stamp))throw Error("Destination changed. Validate again.");
        stamp=result.stamp;
        hashes.push(result.chunk);
        totals.inserted+=result.inserted;
        totals.changed+=result.changed;
        totals.unchanged+=result.unchanged;
      }catch(e){
        const err=/** @type {Item} */(e);
        if(!err.detail?.row)throw e;
        let offset=0;
        while(err.detail?.row){
          const index=offset+err.detail.row-1;
          errors.push({row:mapped.lines[at+index],field:err.detail.field||"File",error:err.message});
          offset=index+1;
          if(offset>=rows.length)break;
          try{await post("inspect",{...base,rows:rows.slice(offset)});break;}
          catch(next){if(!next||typeof next!=="object"||!("detail" in next))throw next;
            Object.assign(err,next);if(!err.detail?.row)throw next;}
        }
      }
    }
    const currentStamp=stamp;
    const previous=jobs.find(j=>j.options.file===file&&j.stage==="staging");
    async function stage(){
      const job=previous?.id||(await post(source?"begin-migration":"begin-file",
        {...base,source:source||null,backup:panel.verified,stamp:currentStamp,count:mapped.rows.length,file,chunks:hashes})).id;
      for(const [index,chunk] of chunks.entries()){
        const key=await identity(job+"/"+index);
        const result=await post("stage",{...chunk,job},key);
        const progress=document.getElementById("file-progress");
        if(progress)progress.textContent=result.loaded+" rows staged";
        if(paused){await post("pause-upload",{job});break;}
      }
      ctx.guard(()=>true);ctx.refresh();
    }
    let paused=false,started=false;
    const safeErrors=errors.map((/** @type {Item} */ e)=>[e.row,e.field,e.error]);
    ctx.show(html`${heading("Review file delivery")}
      <p>${schema.name} · ${mapped.rows.length} mapped rows · ${errors.length} validation issues</p>
      ${errors.length?html`<div role="alert">Fix the input before staging. Check each listed row and column.</div>
        ${table(["Row","Field","Issue"],safeErrors.slice(0,20))}
        <button @click=${()=>download("issues.csv",[["Row","Field","Issue"],...safeErrors])}>Download issues</button>`:
        html`<div class="panel work-form"><p>${totals.inserted} new · ${totals.changed} changed · ${totals.unchanged} unchanged</p>
        <p>Matching keys update existing rows. No observations change until you apply the validated rows.</p>
        ${table(["Time",...schema.fields.map((/** @type {Item} */ f)=>f.name)],
          mapped.rows.slice(0,5).map((/** @type {Item} */ r)=>[r.observedAt,
            ...schema.fields.map((/** @type {Item} */ f)=>String(r[f.key]??"Missing"))]))}
        <div class="row"><button @click=${()=>ctx.run(async()=>{
          await post("template",{...base,mapping:settings});
          const el=document.getElementById("file-progress");if(el)el.textContent="Saved mapping for schema "+schema.version;
        })}>Save mapping</button>
        <button class="primary" @click=${()=>ctx.run(async()=>{
          if(started)return;started=true;try{await stage();}finally{started=false;}
        })}>${previous?"Resume staging":"Stage rows"}</button>
        <button @click=${()=>{if(started)paused=true;}}>Pause after chunk</button></div>
        <output id="file-progress" aria-live="polite"></output></div>`}
      <div class="row"><button @click=${back}>Back</button><button @click=${ctx.refresh}>Cancel</button></div>`);
  }
  const pageSize=25;
  let dependenciesPage=0,jobsPage=0;
  /** @param {number} total @param {number} page @param {(n:number)=>void} change */
  function paging(total,page,change){
    if(total<=pageSize)return "";
    return html`<div class="row"><button ?disabled=${!page}
      @click=${()=>{change(page-1);draw();}}>Previous</button>
      <span aria-live="polite">${page*pageSize+1}–${Math.min((page+1)*pageSize,total)} of ${total}</span>
      <button ?disabled=${(page+1)*pageSize>=total}
        @click=${()=>{change(page+1);draw();}}>Next</button></div>`;
  }
  const draw=()=>ctx.show(html`${heading("Imports and migration")}
    ${!active?"Archived project":!choices.length?html`<a href=${"#"+ctx.project.id+"/datasets"}>Create a dataset first</a>`:
    html`<form class="panel work-form" @submit=${submit(ctx,async (values,form)=>{
      const source=values.source||"";
      if(source===values.target)throw Error("Choose a separate destination.");
      if(source&&!panel.verified)throw Error("Create and verify a full backup first.");
      const f=/** @type {HTMLInputElement} */(form.elements.namedItem("delivery")).files?.[0];
      if(!f||f.size>16*1024*1024)throw Error("Choose a UTF-8 CSV file of up to 16 MiB.");
      const text=new TextDecoder("utf-8",{fatal:true}).decode(await f.arrayBuffer());
      mapping(datasets.find(d=>d.id===values.target)||{},source,text,values.delimiter);
    })}>
    <h2>Load a UTF-8 CSV file</h2>
    <div class="work-fields">
    ${admin?select("Workflow","source",[["","Recurring delivery"],...datasets.map(d=>[d.id,"Migrate "+d.name])]):""}
    ${select("Destination dataset","target",choices)}
    ${select("Delimiter","delimiter",[[",","Comma"],[";","Semicolon"],["\t","Tab"]])}
    <label>CSV with headings<input type="file" name="delivery" accept=".csv,text/csv" required></label></div>
    <small>Migration needs an empty dataset with no consumers and a verified full backup. Active writer grants · ${panel.writers}</small>
    <div class="row"><button class="primary">Map columns</button>
      ${admin?html`<a href=${"#"+ctx.project.id+"/backups"}>${panel.verified?"View verified backup":"Set up a backup"}</a>`:""}</div>
    </form>`}
    <details class="panel"><summary>Source impact · drafts, publications and retained history</summary>
      ${paging(panel.impact.length,dependenciesPage,n=>dependenciesPage=n)}
      ${table(["Dataset","Metric","Dashboard","Use"],panel.impact
        .slice(dependenciesPage*pageSize,(dependenciesPage+1)*pageSize).map((/** @type {Item} */ r)=>[
        datasets.find(d=>d.id===r.dataset_id)?.name||"Retired",r.code+" v"+r.version+" · "+r.unit,
        !r.dashboard?"—":r.draft||r.published?html`<a href=${"#"+ctx.project.id+
          (r.draft?"/design/":"/overview/")+r.dashboard}>${r.name} · r${r.revision}</a>`:r.name+" · r"+r.revision,
        r.draft&&r.published?"Published and draft":r.draft?"Draft":r.published?"Published":"History"
      ]))}
    </details>
    <h2>Deliveries and checkpoints</h2>${paging(jobs.length,jobsPage,n=>jobsPage=n)}
    ${jobs.length?jobs.slice(jobsPage*pageSize,(jobsPage+1)*pageSize).map(summary):"No file deliveries yet."}`);
  draw();
}
