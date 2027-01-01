import {html,heading,date,select,field,table,submit,all} from "./ui.js";
import {recoveryCoverage} from "./backup-coverage.js";

/** @param {import("./ui.js").Item} job */
function coveragePanel(job,expanded=false){
  const item=recoveryCoverage(job);
  if(!item||!["complete","expired","removing"].includes(job.stage))return "";
  return html`<div class="backup-coverage">
    <strong>${item.scope}</strong>
    <span>${item.origin} · ${item.selection}</span>
    <span>Last successful verification · ${item.last?date(item.last):"None recorded"}</span>
    ${item.failed?html`<strong>${item.last?"Failed recheck":"Initial verification failed"} · ${date(item.failed)}</strong>`:""}
    <details ?open=${expanded}><summary>Coverage and exclusions</summary>
      <p>Recovery point · ${item.cutoff?date(item.cutoff):"Unavailable"}</p>
      <p>${item.includes}</p>
      ${item.dashboards!=null?html`<p>Dashboards · ${item.dashboards.toLocaleString()}
        ${item.rows!=null?" · Observations · "+item.rows.toLocaleString():""}</p>`:""}
      <p><b>Excluded</b> · ${item.omissions}</p>
      <p>Expires · ${date(job.expires_at)}</p>
      ${job.result?.bytes!=null?html`<p>${job.result.bytes.toLocaleString()} bytes</p>`:""}
      <small>${job.id}</small>
    </details>
  </div>`;
}

/** @param {import("./ui.js").Context} ctx */
export async function backups(ctx){
  const pageSize=50;
  let offset=0;
  const read=()=>ctx.api("/workspace/backups?offset="+offset);
  /** @param {number} delta */
  const page=async delta=>{
    offset+=delta;
    state=await read();
    draw();
  };
  let state=await read();
  const members=await all(ctx.api,"/members"), users=await all(ctx.api,"/users");
  const boards=await all(ctx.api,"/dashboards");
  let pending=false;
  /** @param {string} action @param {any} [options] */
  async function send(action,options={}){
    if(pending)return;
    pending=true;
    try{
      await ctx.api("/workspace/"+action+"/"+crypto.randomUUID(),"POST",options);
      state=await read();draw();
    } finally {pending=false;}
  }
  /** @param {string} label @param {string} action @param {any} [body] @param {string} [message] */
  const button=(label,action,body={},message="")=>html`<button
    @click=${()=>ctx.run(async()=>{if(!message||confirm(message))await send(action,body);})}>${label}</button>`;
  /** @param {any} job */
  function controls(job){
    const ref={id:job.id};
    if(ctx.project.archived)return "";
    if(["working","queued"].includes(job.stage)&&job.owner_id===ctx.me.id)
      return button("Cancel","cancel",ref,"Cancel this operation?");
    if(["failed","cancelled"].includes(job.stage)&&job.owner_id===ctx.me.id)
      return button("Retry","retry",ref);
    if(!["backup","configuration"].includes(job.operation)||job.stage!=="complete")return "";
    if(!state.canBackup&&job.operation==="backup")return "Backup permission required";
    if(!recoveryCoverage(job)?.available)return html`Recovery window closed
      ${button("Expire","expire",ref,"Remove this expired package from storage?")}`;
    return html`<div class="row">${button("Verify","verify",ref)}
      ${recoveryCoverage(job)?.verified?html`<button data-restore=${job.id} @click=${()=>ctx.run(()=>restore(job))}>Restore a copy</button>`:""}
      ${button("Expire","expire",ref,"Permanently remove this package from backup storage?")}</div>`;
  }
  /** @param {any} job */
  async function restore(job){
    const fresh=await read();
    state=fresh;
    const valid=()=>state.jobs.find((/** @type {any} */ row)=>row.id===job.id&&
      recoveryCoverage(row)?.verified&&(row.operation!=="backup"||state.canBackup));
    if(!valid()){draw();return}
    clearTimeout(timer);
    const back=()=>{
      restoring=false;
      draw();
      /** @type {HTMLElement|null} */(document.querySelector(`[data-restore="${job.id}"]`))?.focus();
    };
    restoring=true;
    const recheck=async()=>{
      state=await read();
      if(ctx.signal.aborted||!restoring)return false;
      const allowed=!!valid();
      const form=document.querySelector(".private-restore");
      if(form){
        const action=/** @type {HTMLButtonElement} */(form.querySelector(".primary"));
        action.disabled=!allowed;
        const feedback=form.querySelector("[role=alert]");
        if(feedback)feedback.textContent=allowed?"":"Package no longer available. Return to the backup list.";
      }
      return allowed;
    };
    checkForm=recheck;
    ctx.show(html`${heading("Restore a private copy")}
      <form class="panel work-form private-restore" @submit=${submit(ctx,async values=>{
        if(await recheck()&&confirm("Create a new private project with only your account as administrator?")){
          await send("recover",{...values,id:job.id});
        }
      })}>
        ${coveragePanel(job,true)}
        <div role="alert"></div>
        ${field("New project name","name")}${field("New address code","slug")}
        <div class="row"><button type="button" @click=${back}>Back</button>
        <button class="primary">Create private copy</button></div>
      </form>`);
    /** @type {HTMLElement|null} */(document.querySelector(".private-restore input"))?.focus();
    const expiry=Date.parse(job.expires_at);
    const schedule=()=>{
      if(ctx.signal.aborted||!restoring)return;
      const ms=expiry-Date.now();
      if(ms>0)timer=window.setTimeout(schedule,Math.min(ms,86400000));
      else ctx.run(async()=>{await recheck()});
    };
    schedule();
  }
  let timer=0,restoring=false;
  /** @type {()=>Promise<boolean>} */
  let checkForm=async()=>false;
  document.addEventListener("visibilitychange",()=>{
    if(!document.hidden)ctx.run(async()=>{
      if(restoring)await checkForm();
      else {state=await read();if(!restoring)draw()}
    });
  },{signal:ctx.signal});
  function draw(){
    restoring=false;
    const jobs=/** @type {any[]} */(state.jobs);
    const latest=Date.parse(state.latest?.expires_at)>Date.now()?state.latest:null;
    const restored=state.restored;
    const busy=jobs.some(j=>["queued","working"].includes(j.stage));
    const manage=ctx.me.portal&&!ctx.project.archived;
    ctx.show(html`${heading("Backup center")}
      ${latest&&Date.parse(latest.expires_at)-Date.now()<=7*86400000?
        html`<p role="alert">The latest verified full backup expires within seven days. Create and verify a new backup.</p>`:""}
      <div class="panel work-grid">
        <div><small>Verified local project backup</small><h2>${date(latest?.verified_at)}</h2>
          ${latest?html`<span>${Math.floor((Date.now()-Date.parse(latest.result.cutoff))/3600000)} hours old · Until ${date(latest.expires_at)}</span>`:
      html`<strong role="alert">No usable verified full backup</strong>`}</div>
        <div><small>Last private restore</small><h2>${date(restored)}</h2></div>
        <div><small>Next scheduled backup</small><h2>${date(state.schedule?.due)}</h2></div>
      </div>
      <details class="panel"><summary>What requires an installation backup?</summary>
        <p>Project packages omit saved report editions and private decisions. To recover those records,
          restore the full installation in isolation with matching keys and configuration.
          Quarantine the database before reopening access and reapprove each eligible report.</p>
        <p>Installation backups are managed separately. The verification dates below apply to project packages only.</p>
      </details>
      ${ctx.project.archived?"This project is archived.":html`
        <section class="panel"><h2>Protect this project</h2>
        <p>Configuration copies contain definitions and published layouts. Full packages also include
        observations, receipts and history. Packages require an operator worker and expire after 30 days.</p>
        <form class="row" @submit=${submit(ctx,async d=>send("configuration",{dashboard:d.dashboard}))}>
        ${select("Structure to copy","dashboard",[["","All published dashboards"],...boards.map(b=>[b.id,b.design.name])])}
        <button>Copy configuration</button></form>
        <div class="row">
        ${state.canBackup?button("Create full backup","backup",{},"Include all observations in an encrypted package?"):
          "Full backups require an explicit operator assignment."}</div>
        ${state.canBackup?html`<form class="row" @submit=${submit(ctx,async d=>send("schedule",{days:+d.days}))}>
          ${select("Automatic backups","days",[["0","Off"],["1","Daily"],["2","Every 2 days"],["3","Every 3 days"],
            ["4","Every 4 days"],["5","Every 5 days"],["6","Every 6 days"],["7","Weekly"]],String(state.schedule?.days||0))}
          <button>Save schedule</button></form>`:""}</section>
        ${manage?html`<details class="panel"><summary>Backup permissions</summary>
          ${members.filter(m=>m.role==="admin").map(m=>html`<div class="row">
            <strong>${users.find(u=>u.id===m.userId)?.name||m.userId}</strong>
            ${state.operators.includes(m.userId)?
              button("Revoke backup access","revoke-backup",{id:m.userId},"Revoke full backup rights?"):
              button("Grant backup access","grant-backup",{id:m.userId},"Allow full export and private restore for this administrator?")}
          </div>`)}</details>`:""}`}
      <div class="row"><h2>Recent operations</h2>
      ${offset||state.more?html`<button ?disabled=${!offset} @click=${()=>ctx.run(()=>page(-pageSize))}>Newer</button>
      <button ?disabled=${!state.more} @click=${()=>ctx.run(()=>page(pageSize))}>Older</button>
      <small>Active operations and the latest verified copy stay visible.</small>`:""}<button @click=${ctx.refresh}>Refresh</button></div>
      ${busy?html`<p role="status">Waiting for the backup worker. Checking progress automatically.</p>`:""}
      <div class="backup-history">${table(["Operation","Status","Details","Actions"],jobs.map(j=>[
        html`<b>${j.operation}</b><br/>${date(j.created_at)}`,
        html`${recoveryCoverage(j)?.state??j.stage}${["working","queued"].includes(j.stage)?" · "+j.progress+"%":""}<br/>Attempts · ${j.attempt}`,
        j.result.error||coveragePanel(j)|| (j.operation==="verify"&&j.result.id?"Package · "+j.result.id:"")|| (j.result.project?html`<a href=${"#"+j.result.project+"/overview"}>Open private copy</a>
        <details><summary>Mapping report</summary>
          ${Object.entries(j.result.mapping||{}).map(([source,target])=>html`<p>${source} → ${target}</p>`)}
          <p>Review proposed roles before assigning access.</p>
          ${(j.result.proposedMembers||[]).map((/** @type {any} */ m)=>html`<p>${m.name} · ${m.role}</p>`)}
        </details>`:
        j.result.bytes?html`<details><summary>${j.result.bytes.toLocaleString()} bytes</summary>
        <p>Expires ${date(j.expires_at)}</p><p>${j.result.counts.observations||0} rows</p>
        <small>${j.id}</small></details>`:j.id),controls(j)]))}</div>`);
    clearTimeout(timer);
    const now=Date.now();
    const remaining=jobs.filter(j=>recoveryCoverage(j,now)?.available).map(j=>Date.parse(j.expires_at)-now);
    if((busy||remaining.length)&&!ctx.signal.aborted)timer=window.setTimeout(()=>ctx.run(async()=>{
      const next=await read();
      if(!restoring&&!ctx.signal.aborted){state=next;draw()}
    }),Math.min(busy?5000:86400000,...remaining));
  }
  ctx.signal.addEventListener("abort",()=>clearTimeout(timer));
  draw();
}
