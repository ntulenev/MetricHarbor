import {html,field,heading,select,submit,table,all,date} from "./ui.js";
import {download,identity,parseCsvAsync,planDelivery} from "./csv.js";
import {projectPath} from "./routes.js";
import {deliveryHints} from "./csv-sample.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Context} ctx */
export async function deliveries(ctx) {
  let panel=await ctx.api("/workspace/migration-panel");
  const datasets=(await all(ctx.api,"/datasets")).filter(s=>!s.archived);
  const admin=ctx.project.role==="admin";
  const active=!ctx.project.archived;
  let jobs=/** @type {Item[]} */(panel.jobs);
  const target=datasets.find(d=>d.id===ctx.id);
  const match=/^([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})_(\d+)$/i.exec(ctx.sub);
  const repair=match?.[1];
  const unavailable=()=>ctx.show(html`${heading("Imports and migration")}
    <p role="alert">This destination or receipt is unavailable or has changed. Reopen the receipt to review the current dataset.</p>`);
  if(ctx.id&&!target)return unavailable();
  let original=/** @type {number|undefined} */(undefined);
  if(ctx.sub){
    if(!active||!target||!repair||Number(match?.[2])!==target.version)return unavailable();
    const receipt=await ctx.api("/datasets/"+target.id+"/imports/"+repair)
      .catch(error=>{if([403,404].includes(error.status))return null;throw error;});
    if(receipt?.status!=="rejected")return unavailable();
    original=receipt.schemaVersion;
  }
  /** @param {string} dataset @param {string} batch */
  const link=(dataset,batch)=>html`<a href=${"#"+ctx.project.id+"/datasets/"+dataset+"/"+batch}>
    Rejected batch ${batch}</a>`;
  const drift=!!repair&&original!==target?.version;
  const context=repair&&target?html`<p>${ctx.project.name} · ${target.name} · v${target.version}
    <br>${link(target.id,repair)}
    ${drift?html`<strong role="alert">${original?"Submitted with v"+original:"Original version unavailable"}.
      Review the mapping for current schema v${target.version} before staging.</strong>`:""}</p>`:"";
  /** @param {Item} d */
  const label=d=>d.name+" · "+d.key+" · v"+d.version;
  /** @param {Item} d */
  const destinationLabel=d=>ctx.project.name+" / "+label(d)+" · /"+ctx.project.slug;
  const choices=(target?[target]:datasets).map(d=>[d.id,label(d)]);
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
      if(action==="apply-file"){
        const destination=datasets.find(d=>d.id===job.options.target);
        if(!destination||destination.version!==job.options.schema)return unavailable();
        if(!confirm("Apply validated rows to "+destinationLabel(destination)+
          (job.options.repair?" for rejected batch "+job.options.repair:"")+"?"))return;
      }
      if(action==="takeover"&&!confirm("Take responsibility for this migration? This action is recorded."))return;
      await post(action,{job:job.id},action==="apply-file"?await identity(job.id+"/apply"):undefined);ctx.refresh();
    })}>${label}</button>`;
  }
  /** @param {Item} job */
  function summary(job){
    const target=datasets.find(d=>d.id===job.options.target);
    return html`<div class="panel work-form">
      <div><small>${date(job.updated_at)} · ${job.operation} · ${job.stage}</small>
      <h2>${target?destinationLabel(target):"Retired destination"}</h2>
      ${job.options.repair?html`<p>${ctx.project.name} · ${link(job.options.target,job.options.repair)}</p>`:""}</div>
      <progress max="100" value=${job.progress} aria-label="Upload progress"></progress>
      <span>${job.progress}% · ${job.options.count} rows · ${job.result.loaded??job.options.count} processed</span>
      ${job.takeover&&active? action(job,"takeover","Take over migration"):active?html`<div class="row">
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
      <p>${ctx.project.anonymousViewer?"Review visitor approvals after switching published dashboards.":"Private project."}
        Pause writers before backup and keep them paused through reversal tests. Scoped integrations need new grants after the switch. New grants end automatic rollback. All matching published dashboards and latest metrics will move together.
        New data, permission changes and open drafts can block the switch.</p>
      ${admin&&!job.takeover&&active&&(reverse||!blocked)?html`<form class="work-form" @submit=${submit(ctx,async values=>{
        if(!confirm(reverse?"Return all affected publications to their original source?":
          "Publish the replacement for every affected dashboard?"))return;
        await post(reverse?"rollback":"cutover",{job:job.id,reason:values.reason});
        ctx.refresh();
      })}>${field("Reason and expected differences","reason")}
      <button class="primary">${reverse?"Return to original source":"Switch publications"}</button></form>`:""}`;
  }
  /** @param {Item} schema @param {string} source @param {{headers:string[],rows:string[][],lines:(string|number)[]}} file */
  function mapping(schema,source,file,previous=/** @type {Item|undefined} */(undefined)){
    const saved=previous??panel.templates.find((/** @type {Item} */ t)=>t.dataset_id===schema.id&&t.schema_version===schema.version)?.settings;
    const sample=!saved&&ctx.id===schema.id ? deliveryHints(file,schema.fields) : null;
    const columns=file.headers.map((v,i)=>[String(i),v]);
    const choice=(/** @type {string} */ name,/** @type {string} */ code)=>{
      if(sample){
        if(name==="time")return sample.time ? String(sample.time.index) : "";
        const index=sample.columns.get(code);
        if(index!==undefined)return index;
      }
      const index=file.headers.indexOf(saved?.[name]??code);return index>=0?String(index):"";
    };
    ctx.guard(()=>confirm("Leave the delivery preview? Saved checkpoints are retained."));
    const back=()=>{ctx.guard(()=>true);ctx.refresh();};
    ctx.show(html`${heading("Map file columns")}${context}
      <p>${file.rows.length} rows · ${destinationLabel(schema)} · ${schema.timeZone} · ${schema.grain}</p>
      <form class="panel work-form" @submit=${submit(ctx,async (d,form)=>{
        const work=preparation(form);
        const mapped=await planDelivery(file,schema,d,work.signal,
          n=>work.show("Mapping "+n.toLocaleString()+" of "+file.rows.length.toLocaleString()+" rows"))
          .finally(work.done);
        if(!mapped||work.signal.aborted)return;
        const settings=Object.fromEntries(Object.entries(d).map(([k,v])=>[k,k==="time"||k.startsWith("col-")?
          v===""?"":file.headers[Number(v)]:v]));
        await preview(schema,source,mapped,settings,()=>mapping(schema,source,file,settings));
      })}>
        <div class="work-fields">
        ${select("Observation timestamp","time",[["","Choose timestamp"],...columns],choice("time","observedAt"))}
        ${select("Timestamp format","format",schema.grain==="day"&&schema.timeZone!=="UTC"?[["iso","Local midnight with explicit offset"]]:[["iso","ISO with Z or UTC offset"],["date","YYYY-MM-DD at UTC midnight"]],saved?.format??sample?.time?.format)}
        ${select("Decimal separator","decimal",[[".","Point"],[",","Comma"]],saved?.decimal)}
        ${field("Missing value marker","nullText",saved?.nullText??"NULL","text",false)}
        ${schema.fields.some((/** @type {Item} */ f)=>!f.required&&f.type!=="text")?
          select("Blank optional numbers, dates and booleans","blankTyped",
            [["validate","Use the missing value marker"],["missing","Also treat blanks as missing"]],
            saved?.blankTyped??(sample?.blankTyped?"missing":"validate")):""}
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
    const batchSize=1000;
    let cancelled=false;
    const progress=document.createElement("output");
    progress.setAttribute("aria-live","polite");
    ctx.show(html`${heading("Validate delivery")}<div class="panel work-form">${progress}
      <button @click=${()=>{cancelled=true;back();}}>Cancel validation</button></div>`);
    /** @type {Item[]} */
    const chunks=[];
    /** @type {string[]} */
    const hashes=[];
    let stamp;
    progress.textContent="Validating "+mapped.count+" rows…";
    for(let start=0;start<mapped.count;){
      const at=start;
      let rows=mapped.batch(start,batchSize);
      const encoder=new TextEncoder();
      while(rows.length>1&&encoder.encode(JSON.stringify(rows)).length>1800000)
        rows=rows.slice(0,Math.ceil(rows.length/2));
      start+=rows.length;
      const data={...base,rows};
      chunks.push({at,length:rows.length});
      if(cancelled||ctx.signal.aborted)return;
      const result=await post("inspect",{...data,collect:true});
      if(cancelled||ctx.signal.aborted)return;
      progress.textContent=start+" of "+mapped.count+" rows checked";
      if(result.errors){
        for(const issue of result.errors)
          errors.push({row:mapped.line(at+issue.row-1),field:issue.field||"File",error:issue.code.replaceAll("_"," ")});
        continue;
      }
      if(stamp&&JSON.stringify(stamp)!==JSON.stringify(result.stamp))throw Error("Destination changed. Validate again.");
      stamp=result.stamp;
      hashes.push(result.chunk);
      totals.inserted+=result.inserted;
      totals.changed+=result.changed;
      totals.unchanged+=result.unchanged;
    }
    const currentStamp=stamp;
    const file=await identity(JSON.stringify(repair?[base,source,hashes,repair]:[base,source,hashes]));
    if(cancelled||ctx.signal.aborted)return;
    const previous=jobs.find(j=>!j.takeover&&j.options.file===file&&j.options.repair===repair&&j.stage==="staging");
    const beginKey=crypto.randomUUID();
    let jobId=previous?.id,position=Number(previous?.result.position??0);
    async function stage(){
      paused=false;
      const job=jobId??=(await post(source?"begin-migration":"begin-file",
        {...base,repair,reviewedSchema:drift?schema.version:undefined,source:source||null,backup:panel.verified,stamp:currentStamp,count:mapped.count,file,chunks:hashes},beginKey)).id;
      for(const [index,chunk] of chunks.entries()){
        if(ctx.signal.aborted)return;
        if(index<position)continue;
        const key=await identity(job+"/"+index);
        const result=await post("stage",{...base,rows:mapped.batch(chunk.at,chunk.length),job},key);
        position=index+1;
        const progress=document.getElementById("file-progress");
        if(progress)progress.textContent=result.loaded+" rows staged";
        if(paused&&result.loaded<mapped.count){await post("pause-upload",{job});break;}
      }
      ctx.guard(()=>true);ctx.refresh();
    }
    let paused=false,started=false;
    const safeErrors=(limit=errors.length)=>errors.slice(0,limit).map((/** @type {Item} */ e)=>[e.row,e.field,e.error]);
    ctx.show(html`${heading("Review file delivery")}${context}
      <p>${destinationLabel(schema)} · ${mapped.count} mapped rows · ${errors.length} validation issues</p>
      ${errors.length?html`<div role="alert">Fix the input before staging. Check each listed row and column.</div>
        ${table(["Row","Field","Issue"],safeErrors(20))}
        <button @click=${()=>download("issues.csv",[["Row","Field","Issue"],...safeErrors()])}>Download issues</button>`:
        html`<div class="panel work-form"><p>${totals.inserted} new · ${totals.changed} changed · ${totals.unchanged} unchanged</p>
        <p>Matching keys replace full rows. Unmapped optional fields clear existing values. No observations change until you apply the validated rows.</p>
        ${table(["Time",...schema.fields.map((/** @type {Item} */ f)=>f.name)],
          mapped.batch(0,5).map((/** @type {Item} */ r)=>[r.observedAt,
            ...schema.fields.map((/** @type {Item} */ f)=>String(r[f.key]??"Missing"))]))}
        <div class="row"><button @click=${()=>ctx.run(async()=>{
          await post("template",{...base,mapping:settings});
          const el=document.getElementById("file-progress");if(el)el.textContent="Saved mapping for schema "+schema.version;
        })}>Save mapping</button>
        <button class="primary" @click=${()=>ctx.run(async()=>{
          if(started)return;
          if(drift&&!confirm("I reviewed the mapping for "+schema.name+" v"+schema.version+
            " after this delivery was rejected under "+(original?"v"+original:"an unknown schema")+". Continue?"))return;
          started=true;try{await stage();}finally{started=false;}
        })}>${previous?"Resume staging":"Stage rows"}</button>
        <button @click=${()=>{if(started)paused=true;}}>Pause after chunk</button></div>
        <output id="file-progress" aria-live="polite"></output></div>`}
      <div class="row"><button @click=${back}>Back</button><button @click=${ctx.refresh}>Cancel</button></div>`);
  }
  const pageSize=25;
  let dependenciesPage=0,jobsPage=0;
  /** @param {boolean} total @param {number} page @param {(n:number)=>void} change */
  function paging(total,page,change){
    if(!page&&!total)return "";
    /** @param {number} next */
    const open=next=>ctx.run(async()=>{
      const old=page;
      change(next);
      try{
        panel=await ctx.api("/workspace/migration-panel?offset="+jobsPage*pageSize+"&impact="+dependenciesPage*pageSize);
        jobs=panel.jobs;
        draw();
      }catch(error){change(old);throw error;}
    });
    return html`<div class="row"><button ?disabled=${!page} @click=${()=>open(page-1)}>Previous</button>
      <span aria-live="polite">Page ${page+1}</span>
      <button ?disabled=${!total} @click=${()=>open(page+1)}>Next</button></div>`;
  }
  /** @param {HTMLFormElement} form */
  function preparation(form){
    const controller=new AbortController();
    const signal=AbortSignal.any([controller.signal,ctx.signal]);
    const panel=document.createElement("div");
    const output=document.createElement("output");
    const cancel=document.createElement("button");
    cancel.type="button";
    cancel.textContent="Cancel preparation";
    cancel.onclick=()=>controller.abort();
    panel.className="panel row";
    panel.append(output,cancel);
    form.before(panel);
    form.hidden=true;
    cancel.focus();
    return {signal,show:(/** @type {string} */ message)=>output.textContent=message,done:()=>{
      panel.remove();
      form.hidden=false;
      if(!ctx.signal.aborted)form.querySelector("button.primary")?.scrollIntoView({block:"nearest"});
    }};
  }
  const maxRows=600000,partBytes=16*1024*1024,totalBytes=6*partBytes;
  const checkpoints=()=>target?jobs.filter(j=>j.options.target===target.id&&(!repair||j.options.repair===repair)):jobs;
  const draw=()=>ctx.show(html`${heading("Imports and migration")}
    ${!active?"Archived project":!choices.length?html`<a href=${"#"+ctx.project.id+"/datasets"}>Create a dataset first</a>`:
    html`<form class="panel work-form" @submit=${submit(ctx,async (values,form)=>{
      const source=values.source||"";
      if(target&&(source||values.target!==target.id))return unavailable();
      if(source===values.target)throw Error("Choose a separate destination.");
      if(source&&!panel.verified)throw Error("Create and verify a full backup first.");
      const files=Array.from(/** @type {HTMLInputElement} */(form.elements.namedItem("delivery")).files||[]);
      if(!files.length||files.some(f=>f.size>partBytes)||files.reduce((n,f)=>n+f.size,0)>totalBytes)
        throw Error("Choose CSV parts up to 16 MiB each and 96 MiB in total.");
      /** @type {{headers:string[],rows:string[][],lines:(number|string)[]}[]} */
      const parts=[];
      let count=0;
      const work=preparation(form);
      try{
        for(const f of files){
          work.show("Reading "+f.name);
          const text=new TextDecoder("utf-8",{fatal:true}).decode(await f.arrayBuffer());
          const part=await parseCsvAsync(text,values.delimiter,maxRows-count,work.signal,
            n=>work.show("Reading "+f.name+" · "+Math.floor(n*100/text.length)+"%"));
          if(!part||work.signal.aborted)return;
          if(parts.length&&JSON.stringify(parts[0].headers)!==JSON.stringify(part.headers))
            throw Error("All parts need identical headings in the same order.");
          count+=part.rows.length;
          parts.push({...part,lines:files.length===1?part.lines:part.lines.map(i=>f.name+" · "+i)});
        }
        if(source){
          const size=await ctx.api("/workspace/migration-panel?dataset="+source);
          if(work.signal.aborted)return;
          if(size.sourceRows!==count)throw Error("Supply all "+size.sourceRows+" source rows in these files.");
        }
      }finally{work.done();}
      mapping(datasets.find(d=>d.id===values.target)||{},source,{
        headers:parts[0].headers,rows:parts.length===1?parts[0].rows:parts.flatMap(p=>p.rows),
        lines:parts.length===1?parts[0].lines:parts.flatMap(p=>p.lines)
      });
    })}>
    <h2>Load a UTF-8 CSV file</h2>${context}
    ${target?html`<p>Destination · ${destinationLabel(target)}<br>
      <a href=${projectPath(ctx.project.slug,"deliveries")}>Start a separate import or migration</a></p>`:""}
    ${repair&&checkpoints().length?html`<p>Repair history on this page ·
      ${checkpoints().map(j=>j.stage+" ("+j.options.count+" rows)").join(", ")}.
      Check coverage before repeating a repair.</p>`:""}
    <p>Up to 600,000 rows · 16 MiB per file · 96 MiB total. Select all CSV parts with identical headings together.</p>
      <div class="work-fields" @change=${(/** @type {Event} */ event)=>{
        const select=event.target;
        if(!(select instanceof HTMLSelectElement)||!["source","target"].includes(select.name))return;
        const id=select.value;
        const form=select.form;
        if(!form)return;
        const file=form.querySelector("input[type=file]");
        if(file instanceof HTMLInputElement)file.value="";
        if(select.name==="target")return;
        form.querySelector(".migration-help")?.toggleAttribute("hidden",!id);
        form.querySelector(".delivery-help")?.toggleAttribute("hidden",!!id);
        const size=document.getElementById("source-size");
        if(!size)return;
        size.textContent=id?"Counting source rows…":"";
        if(id)ctx.run(async()=>{
          const info=await ctx.api("/workspace/migration-panel?dataset="+id);
          if(select.value===id)size.textContent=info.sourceRows.toLocaleString()+" source rows · "+
            (info.sourceRows>maxRows?"Over the migration limit":"Within the row limit");
        });
      }}>
        ${admin&&!target?select("Workflow","source",[["","Recurring delivery"],...datasets.map(d=>[d.id,"Migrate "+label(d)])]):""}
    ${select("Destination dataset","target",choices,ctx.id)}
    ${select("Delimiter","delimiter",[[",","Comma"],[";","Semicolon"],["\t","Tab"]])}
    <label>CSV with headings<input type="file" name="delivery" accept=".csv,text/csv" multiple required></label></div>
      <output id="source-size" aria-live="polite"></output>
    <small class="delivery-help">Validate the file and review changed keys for the selected dataset before applying rows.</small>
    <div class="migration-help" hidden><small>Migration needs an empty dataset with no consumers and a verified full backup. Active writer grants · ${panel.writers}</small>
      ${admin?html`<a href=${"#"+ctx.project.id+"/backups"}>${panel.verified?"View verified backup":"Set up a backup"}</a>`:""}</div>
    <div class="row"><button class="primary">Map columns</button></div>
    </form>`}
    <details class="panel"><summary>Source impact · drafts, publications and retained history</summary>
      ${paging(panel.moreImpact||panel.grants.length>pageSize,dependenciesPage,n=>dependenciesPage=n)}
      ${table(["Dataset","Metric","Dashboard","Page / widget","Use"],panel.impact
        .map((/** @type {Item} */ r)=>[
        datasets.find(d=>d.id===r.dataset_id)?.name||"Retired",r.code+" v"+r.version+" · "+r.unit,
        !r.dashboard?"—":r.draft||r.published?html`<a href=${"#"+ctx.project.id+
          (r.draft?"/design/":"/overview/")+r.dashboard}>${r.name} · r${r.revision}</a>`:r.name+" · r"+r.revision,
        r.widget?r.page+" / "+r.widget:"—",
        r.draft&&r.published?"Published and draft":r.draft?"Draft":r.published?"Published":"History"
      ]))}
      ${admin&&panel.grants.length?table(["Active integration","Profile","Scope"],panel.grants.slice(0,pageSize)
        .map((/** @type {Item} */ g)=>[g.subject,g.profile,g.dataset_id?datasets.find(d=>d.id===g.dataset_id)?.name||g.dataset_id:"Project"] )):""}
    </details>
    <h2>Deliveries and checkpoints</h2>${paging(panel.more,jobsPage,n=>jobsPage=n)}
    ${checkpoints().length?checkpoints().map(summary):"No file deliveries yet."}`);
  draw();
}
