import {html,all,date,submit} from "./ui.js";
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
  /** @param {Item} dataset */
  function proof(dataset){
    let ticket=0;
    return html`<form class="row" @input=${(/** @type {Event} */ event)=>{
      ticket++;
      const output=/** @type {HTMLFormElement} */(event.currentTarget).querySelector("output");
      if(output)output.textContent="";
    }} @submit=${submit(ctx,async(values,form)=>{
      const output=form.querySelector("output");
      if(!output)return;
      const attempt=++ticket;
      output.textContent="Checking delivery…";
      try{
        const receipt=await ctx.api("/datasets/"+dataset.id+"/imports/"+encodeURIComponent(values.batch.trim()));
        const [live,current]=await Promise.all([all(ctx.api,"/integrations"),ctx.api("/datasets/"+dataset.id)]);
        if(attempt!==ticket||ctx.signal.aborted)return;
        const writer=live.find(g=>g.id===receipt.actor&&g.profile==="writer"&&!g.revoked&&
          Date.parse(g.expires)>Date.now()&&g.datasets.includes(dataset.id));
        if(!writer||receipt.status!=="accepted"){
          output.textContent="This batch has no accepted receipt from an active writer for this dataset.";
          return;
        }
        const matches=receipt.schemaVersion===current.version&&!current.archived;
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
  return html`<details class="panel work-form">
    <summary>Operator checklist · ${configured.length} of ${datasets.length} datasets configured for automated delivery</summary>
    <p>Automated sources need a writer, an owner, a reporting window and a first delivery.
      A manual upload or an earlier writer can satisfy the delivery count. Verify the current writer with its batch ID after setup or rotation. Check recovery separately.</p>
    <p>${datasets.length-connected.length} without a writer · ${connected.length-configured.length} connected with setup remaining</p>
    <p>To start another project from this one, open <a href=${href("backups")}>Backups</a>,
      copy the configuration, verify the package and restore a private copy. Open Project setup
      in the new project. Layouts start as drafts and access must be granted again.</p>
    <ol><li><a href=${href("members")}>Confirm the team lead and review access</a> · ${ctx.project.admins?.join(", ")}</li>
      <li><a href=${href("integrations")}>Connect a dedicated data writer</a> · ${writers.length} active</li>
      <li>Match each source to a dataset, assign an owner and set expected reporting windows in
        <a href=${href("health")}>Project health</a>.</li>
      <li><a href=${href("backups")}>Check recovery</a> · ${full?"Verified local full backup · "+date(full.verified_at):
        "No verified local full backup"} · ${backups.schedule?.due?"Next "+date(backups.schedule.due):"No schedule"}</li>
    </ol>
    ${datasets.map(d=>html`<p><a href=${href("datasets/"+d.id)}>${d.name}</a> ·
      ${writers.filter(w=>w.datasets.includes(d.id)).map(w=>w.subject).join(", ")||"No writer"} ·
      ${eligible.get(d.owner_id)||(d.owner_id?html`<a href=${href("health/"+d.id+"/delivery")}>Reassign owner</a>`:"No owner")} · ${windowFor(d)||"No window"} ·
      ${d.last_imported_at?date(d.last_imported_at):"Awaiting data"}</p>
      ${connected.includes(d)?proof(d):""}`)}
  </details>`;
}
