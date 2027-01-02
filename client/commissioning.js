import {html,all,date,submit} from "./ui.js";
import {keyed} from "lit-html/directives/keyed.js";
import {projectPath} from "./routes.js";
import {localBackup} from "./backup-coverage.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Context} ctx @param {Item[]} datasets @param {Item[]} owners */
export async function commissioning(ctx,datasets,owners){
  if(ctx.project.role!=="admin")return "";
  const [grants,backups,rules]=await Promise.all([all(ctx.api,"/integrations"),
    ctx.api("/workspace/backups"),ctx.api("/quality/rules")]);
  const writers=grants.filter(g=>g.profile==="writer"&&!g.revoked&&Date.parse(g.expires)>Date.now());
  /** @param {Item} d */
  const windowFor=d=>rules.find((/** @type {Item} */ r)=>r.dataset===d.id)?.rule.period;
  const connected=datasets.filter(d=>writers.some(w=>w.datasets.includes(d.id)));
  const eligible=new Map(owners.map(o=>[o.id,o.name]));
  const configured=connected.filter(d=>eligible.has(d.owner_id)&&d.last_imported_at&&windowFor(d)&&windowFor(d)!=="off");
  const full=localBackup(backups);
  /** @param {string} path */
  const href=path=>projectPath(ctx.project.slug,path);
  const confirmed=new Set();
  /** @param {HTMLFormElement} form @param {string} id @param {boolean} verified */
  function mark(form,id,verified){
    if(ctx.signal.aborted||!form.isConnected)return;
    if(verified)confirmed.add(id);
    else confirmed.delete(id);
    const count=form.closest("details")?.querySelector(".receipt-count");
    if(count)count.textContent=String(confirmed.size);
  }
  /** @param {Item} dataset */
  function proof(dataset){
    let ticket=0;
    return html`<form class="row" @input=${(/** @type {Event} */ event)=>{
      ticket++;
      const form=/** @type {HTMLFormElement} */(event.currentTarget);
      mark(form,dataset.id,false);
      const output=form.querySelector("output");
      if(output)output.textContent="";
    }} @submit=${submit(ctx,async(values,form)=>{
      const output=form.querySelector("output");
      if(!output)return;
      const attempt=++ticket;
      mark(form,dataset.id,false);
      output.textContent="Checking delivery…";
      try{
        const receipt=await ctx.api("/datasets/"+dataset.id+"/imports/"+encodeURIComponent(values.batch.trim()));
        const [live,current]=await Promise.all([all(ctx.api,"/integrations"),ctx.api("/datasets/"+dataset.id)]);
        if(attempt!==ticket||ctx.signal.aborted||!form.isConnected)return;
        const writer=live.find(g=>g.id===receipt.actor&&g.profile==="writer"&&!g.revoked&&
          Date.parse(g.expires)>Date.now()&&g.datasets.includes(dataset.id));
        if(!writer||receipt.status!=="accepted"){
          output.textContent="This batch has no accepted receipt from an active writer for this dataset.";
          return;
        }
        const matches=receipt.schemaVersion===current.version&&!current.archived;
        mark(form,dataset.id,matches);
        const submitted=receipt.schemaVersion?"v"+receipt.schemaVersion:"unknown";
        output.textContent=(matches?"Confirmed":"Past delivery")+" · "+writer.subject+" · "+date(receipt.at)+
          " · "+receipt.channel+" · Submitted schema "+submitted+" · Current v"+current.version+
          (matches?"":current.archived?". Dataset archived.":". Validate a new batch with the current schema.");
      }catch{
        if(attempt===ticket)output.textContent="Could not verify this batch. Check the dataset and batch ID.";
      }
    })}>
      <label>Batch ID for ${dataset.name}<input name="batch" required maxlength="36" minlength="36"
        autocomplete="off"></label><button>Verify writer receipt</button><output></output>
    </form>`;
  }
  return html`<details class="panel work-form operator-setup">
    <summary>Operator checklist · ${configured.length} of ${datasets.length} datasets configured</summary>
    <p>Automated sources need a writer, an owner, a reporting window and a first delivery.
      A manual upload or an earlier writer can satisfy the delivery count. Check recovery separately.</p>
    <p><strong>${datasets.length-connected.length} without a writer · ${connected.length-configured.length} connected with setup remaining</strong></p>
    <ol><li><a href=${href("members")}>Confirm the team lead and review access</a> · ${ctx.project.admins?.join(", ")}</li>
      <li><a href=${href("integrations")}>Connect a dedicated data writer</a> · ${writers.length} active</li>
      <li>Match each source to a dataset, assign an owner and set expected reporting windows in
        <a href=${href("health")}>Project health</a>.</li>
      <li><a href=${href("backups")}>Check recovery</a> · ${full?"Verified local full backup · "+date(full.verified_at):
        "No verified local full backup"} · ${backups.schedule?.due?"Next "+date(backups.schedule.due):"No schedule"}</li>
    </ol>
    ${keyed(confirmed,html`
    ${connected.length?html`<p role="status" aria-atomic="true"><strong>Writer receipts verified this visit ·
      <span class="receipt-count">0</span> of ${connected.length} connected datasets</strong></p>
      <p>Check one accepted batch from an active writer on the current schema for each connected dataset.
        Refreshing clears these checks. Repeat after changing a writer or schema.</p>`:""}
    ${datasets.map(d=>html`<section class="setup-feed">
      <h3><a href=${href("datasets/"+d.id)}>${d.name}</a></h3>
      <p>Writer · ${writers.filter(w=>w.datasets.includes(d.id)).map(w=>w.subject).join(", ")||"No writer"}</p>
      <div class="row">
        ${eligible.has(d.owner_id)?html`<span>Owner · ${eligible.get(d.owner_id)}</span>`:
          html`<a href=${href("health/"+d.id+"/delivery")}>${d.owner_id?"Reassign owner":"Assign owner"}</a>`}
        <a href=${href("health/"+d.id+"/window")}>${windowFor(d)&&windowFor(d)!=="off"?
          "Reporting · "+windowFor(d):"Set reporting window"}</a>
      </div>
      <small>${d.last_imported_at?"Last upload · "+date(d.last_imported_at):"Awaiting data"}</small>
      ${connected.includes(d)?proof(d):""}
    </section>`)}`)}
    <details class="setup-copy"><summary>Start another project from this one</summary>
      <p>Open <a href=${href("backups")}>Backups</a>, copy the configuration, verify the package and restore a private copy.
        Open Project setup in the new project. Layouts start as drafts and access must be granted again.</p>
    </details>
  </details>`;
}
