import {html,render,all,submit} from "./ui.js";
import {csvText} from "./csv.js";
import {metricRows} from "./metric-export.js";
import {defaultPeriod} from "./page-query.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Context} ctx */
export async function sharing(ctx) {
  const {project,api}=ctx;
  const enabled=project.anonymousViewer;
  const canApprove=project.role==="admin"&&ctx.me.sharingAllowed;
  const endpoint="/public-approvals";
  const url=location.origin+"/?view=public#"+project.publicAddress+"/overview";
  const root=document.createElement("section");
  root.className="panel sharing";
  /** @type {Item[]} */
  let boards=[];
  /** @type {Set<string>} */
  const selected=new Set();
  /** @type {Item[]|undefined} */
  let preview;
  let rotate=false,busy=false,active=false;
  async function disable(){
    await api("/anonymous-viewer","PUT",{enabled:false},project.revision);
    ctx.refresh();
  }
  async function review(){
    busy=true;
    draw();
    try{
      const payload={publications:boards.filter(b=>selected.has(b.id))
        .map(b=>({dashboard:b.id,revision:b.revision})),rotate};
      if(preview){
        await api(endpoint,"PUT",payload,project.revision);
        ctx.refresh();
        return;
      }
      const approved=await api(endpoint+"/preview","POST",payload,project.revision);
      // Load one revision at a time and fail closed if a selected publication changes.
      for(const board of approved.preview){
        if(ctx.signal.aborted)return;
        board.metrics=await all(api,endpoint+"/"+board.id+"/metrics?publication="+board.revision);
      }
      preview=approved.preview;
    }finally{
      busy=false;
      draw();
      root.querySelector("h3")?.focus();
    }
  }
  /** @param {MouseEvent} e */
  async function copy(e){
    const button=/** @type {HTMLButtonElement} */(e.currentTarget);
    try{await navigator.clipboard.writeText(url);button.textContent="Copied";}
    catch{root.querySelector("input[readonly]")?.scrollIntoView();button.textContent="Copy manually";}
  }
  /** @param {Item} board @param {Item} widget */
  function filterPreview(board,widget){
    const fields=[widget.filterField,...(widget.filters||[])].filter(Boolean);
    if(!fields.length)return "";
    const range=widget.from?widget:defaultPeriod(board.design);
    return html`<details class="choice-review">
      <summary>Preview filter choices</summary>
      <form @input=${(/** @type {Event} */ event)=>{
        const form=/** @type {HTMLFormElement} */(event.currentTarget);
        const output=form.querySelector("output");
        if(output)output.textContent="";
      }} @submit=${submit(ctx,async(data,form)=>{
        const output=form.querySelector("output");
        const controls=form.querySelector("fieldset");
        if(!output||!controls||controls.disabled)return;
        if(data.from>=data.to){output.textContent="Choose an end date after the start date.";return;}
        controls.disabled=true;
        output.textContent="Loading choices…";
        try{
          const path=endpoint+"/"+board.id+"/widgets/"+widget.id+"/choices/";
          const dates=new URLSearchParams({from:data.from,to:data.to,publication:String(board.revision)});
          const choices=await Promise.all(fields.map(field=>api(path+field+"?"+dates,"GET",
            undefined,undefined,ctx.signal)));
          if(!ctx.signal.aborted)output.textContent=choices.map(c=>
            c.name+" · "+(c.values.length?c.values.join(", "):"No observed values")).join("\n");
        }catch(error){
          output.textContent="Could not preview choices. Refresh before approving.";
          throw error;
        }finally{controls.disabled=false;}
      })}>
        <fieldset class="row">
          <legend>Observed values for this widget</legend>
          <label>From<input type="date" name="from" required .value=${range.from} ?readonly=${!!widget.from}></label>
          <label>Until (exclusive)<input type="date" name="to" required .value=${range.to} ?readonly=${!!widget.from}></label>
          <button>Show choices</button>
        </fieldset>
        <output aria-live="polite"></output>
      </form>
    </details>`;
  }
  /** @param {Item} board @param {Item} widget @param {boolean} [right] */
  function visitorReading(board,widget,right=false){
    const w=right?{...widget,...widget.rightAxis,title:widget.title+" · Right axis"}:widget;
    const metric=board.metrics.find((/** @type {Item} */ m)=>m.id===w.metricId&&m.version===w.metricVersion);
    if(!metric)throw Error("The displayed metric changed. Refresh and review the publication again.");
    const fields=/** @type {Item[]} */(metric.schema.fields);
    const local=fields.find(field=>field.id===w.localField);
    const group=fields.find(field=>field.key===w.groupBy);
    const range=w.from?w:defaultPeriod(board.design);
    return html`<section class="visitor-reading">
      <strong>${widget.rightAxis?(right?"Right axis · ":"Left axis · "):""}${metric.name} · ${metric.key} v${metric.version}</strong>
      <p>${metric.category||""} · ${metric.aggregation} · ${metric.unit} · ${metric.precision} decimal places
        · ${metric.schema.timeZone} · ${w.interval}${group?" · Grouped by "+group.name:""}
        ${metric.freshnessHours?" · Freshness "+metric.freshnessHours+" h":""}</p>
      <p>Public dimensions · ${fields.map(f=>f.name+" ("+f.key+", "+f.type+")").join(", ")||"None"}</p>
      <p>${w.from?"Fixed dates":"Default dates · Visitors can change these"} · ${range.from} to ${range.to} (exclusive)
        · ${local?"Restricted to "+local.name+" = "+w.localValue:"No local restriction"}</p>
      ${filterPreview(board,w)}
      <details class="export-review">
        <summary>Preview CSV and reading</summary>
        <p>First available row for the dates above. New observations can change these values.</p>
        <button type="button" @click=${(/** @type {MouseEvent} */ event)=>ctx.run(async()=>{
          const button=/** @type {HTMLButtonElement} */(event.currentTarget);
          const output=button.parentElement?.querySelector("output");
          if(!output||button.disabled)return;
          button.disabled=true;
          output.textContent="Loading sample…";
          try{
            const query=new URLSearchParams({from:range.from,to:range.to,publication:String(board.revision)});
            const data=await api("/dashboards/"+board.id+"/widgets/"+w.id+"/data?"+query,"GET",
              undefined,undefined,ctx.signal);
            const rows=metricRows(project.name,board.id,board.revision,w,metric,data,1);
            output.textContent=(rows.length>1?"":"No observations for the displayed dates. Headers only.\n")+csvText(rows);
          }catch(error){
            output.textContent="Sample unavailable. Refresh before approving.";
            throw error;
          }finally{button.disabled=false;}
        })}>Show sample</button>
        <output aria-live="polite"></output>
      </details>
    </section>`;
  }
  function draw(){
    const names=new Map(boards.map(b=>[b.id,b.design.name]));
    render(html`<div class="row"><div>
      <strong>${enabled?"Visitor link configured":"Private · Sign-in required"}</strong>
      <p>Only approved revisions can be opened without signing in. Publishing a replacement pauses visitor access.</p>
    </div>${enabled?html`<button @click=${()=>ctx.run(disable)}>Disable anonymous viewing</button>`:""}</div>
    ${canApprove&&enabled&&!active?html`<p>No current approvals. Review a published revision to resume visitor access.</p>`:""}
    ${canApprove&&enabled&&active&&project.publicAddress?html`<div class="row">
      <label>Public viewer link<input readonly .value=${url} @focus=${(/** @type {FocusEvent} */ e)=>
        /** @type {HTMLInputElement} */(e.target).select()} /></label>
      <button @click=${copy}>Copy link</button>
      <a class="button" href=${url} target="_blank" rel="noopener noreferrer">Open viewer</a>
    </div>`:""}
    ${!canApprove?"":!boards.length?html`<p>Publish a dashboard to review it for visitors.</p>`:html`
      <h3 tabindex="-1">${preview?"Review visitor access":"Choose published dashboards"}</h3>
      ${preview?html`<div class="approval-preview">
        <p>Anyone with ${rotate?"the replacement link":"the link"} can see these live results, change dates
          and linked filters, and download chart values. Choices can change with dates and new data.
          Other dashboards and record tables stay private.</p>
        ${preview.map(board=>html`<strong>${board.design.name} · r${board.revision}</strong>
          ${board.design.pages.map((/** @type {Item} */ page)=>html`<details open>
            <summary>${page.name}</summary>
            ${page.sections.map((/** @type {Item} */ section)=>html`<ul>
              ${section.widgets.map((/** @type {Item} */ w)=>html`<li>${w.title} · ${w.type}
                ${w.detail?" · opens "+names.get(w.detail.dashboard):""}
                ${visitorReading(board,w)}
                ${w.rightAxis?visitorReading(board,w,true):""}
                ${w.annotations?.map((/** @type {Item} */ note)=>html`<p>${note.title} · ${note.text}</p>`)}
              </li>`)}
              ${section.blocks?.map((/** @type {Item} */ b)=>html`<li>${b.text} ${b.documentation||""}
                ${b.dashboard?" · opens "+names.get(b.dashboard):""}</li>`)}
            </ul>`)}
          </details>`)}
        `)}
        ${rotate?html`<p>The current link will stop working immediately.</p>`:""}
        <p>This replaces the full list of approved dashboards.</p>
      </div>`:html`
      ${boards.map(board=>html`<label class="approval-option">
        <input type="checkbox" .checked=${selected.has(board.id)} ?disabled=${busy}
          @change=${()=>{if(selected.has(board.id))selected.delete(board.id);else selected.add(board.id);draw();}}>
        ${board.design.name} · r${board.revision}</label>`)}
      ${enabled?html`<label class="approval-option"><input type="checkbox" ?disabled=${busy}
        .checked=${rotate} @change=${()=>{rotate=!rotate;}}>Replace the current link</label>`:""}
      `}
      <div class="row">
        <button class="primary" ?disabled=${!selected.size||busy} @click=${()=>ctx.run(review)}>
          ${busy?"Working…":preview?"Approve visitor access":"Review visitor access"}</button>
        ${preview?html`<button ?disabled=${busy} @click=${()=>{preview=undefined;draw();
          root.querySelector("h3")?.focus();}}>Edit selection</button>`:""}
      </div>`}
    `,root);
  }
  if(canApprove){
    const [state,live]=await Promise.all([api(endpoint),all(api,"/dashboards")]);
    if(state.revision!==project.revision)throw Object.assign(Error("Refresh the project"),{status:412});
    boards=live;
    for(const pin of state.publications){
      if(boards.some(b=>b.id===pin.dashboard&&b.revision===pin.revision))selected.add(pin.dashboard);
    }
    active=selected.size>0;
  }
  draw();
  return html`<h2>Anonymous viewing</h2>${root}`;
}
