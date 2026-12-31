import {html,heading,date} from "./ui.js";
import {samplePages,fillSamples} from "./draft-preview.js";
import {eventCaption} from "./event-range.js";
import {sourceChanges} from "./proposal-changes.js";
import "./templates.css";
/** @import {Context,Item} from "./ui.js" */

/** @param {Context} ctx */
export async function proposals(ctx){
  const {api,go,show,signal,run}=ctx;
  const pageSize=12;
  let offset=0,busy=false;
  let life=new AbortController();
  const back=()=>go("overview");
  /** @param {()=>Promise<void>} fn */
  function act(fn){
    if(busy||signal.aborted)return;
    busy=true;
    const actions=document.querySelectorAll(".proposal-actions");
    for(const node of actions)node.setAttribute("disabled","");
    run(async()=>{
      try{await fn();}
      catch(error){
        const e=/** @type {Item} */(error);
        if(e.status===412)throw Error("The proposal, source or audience changed. Reload the inbox and review again.");
        if(e.status===403)throw Error("Check your editor access and the original authoring grant. Review again before adopting.");
        if(e.code==="unknown_metric")throw Error("A proposed version is no longer available. Request an updated proposal.");
        throw error;
      }finally{
        busy=false;
        for(const node of actions)node.removeAttribute("disabled");
      }
    });
  }
  const reload=()=>act(()=>list(offset));
  /** @param {Item} item @param {boolean} adopt */
  async function decide(item,adopt){
    const action=adopt?"adopt":"reject";
    if(!adopt&&!confirm("Reject “"+item.name+"”? This closes the request permanently."))return;
    const result=await api("/proposals/"+item.id,"PUT",
      {action,audienceRevision:item.review?.audience},item.revision);
    if(signal.aborted)return;
    if(adopt)go("design/"+result.dashboard);
    else await list(offset);
  }
  /** @param {Item} item */
  const reject=item=>html`<button @click=${()=>act(()=>decide(item,false))}>Reject</button>`;
  /** @param {number} start */
  async function list(start){
    /** @type {Item[]} */
    const rows=await api("/proposals?cursor="+start+"&limit="+(pageSize+1));
    if(signal.aborted)return;
    life.abort();
    offset=start;
    show(html`${heading("Dashboard proposals",html`<button @click=${back}>Dashboards</button>`)}
      <p>Review designs submitted through the Dashboard author grant. Adoption creates a private draft.
        You decide when to publish it in the designer.</p>
      ${rows.length?"":html`<p class="empty">No proposals yet. A project administrator can grant
        Dashboard author access in Integrations.</p>`}
      ${rows.slice(0,pageSize).map(item=>html`<article class="panel template-review">
        <h2>${item.name} · ${item.state}</h2>
        <p>${item.subject} · ${date(item.submitted)} · ${item.pages} pages · ${item.widgets} widgets</p>
        <details><summary>History</summary>
          <p>Request ${item.id} · Grant ${item.grant}</p>
          ${item.reviewer?html`<p>Last review by ${item.reviewer}</p>`:""}
          ${item.decidedBy?html`<p>${item.state} by ${item.decidedBy} · ${date(item.decided)}</p>`:""}
          ${item.publisher?html`<p>Published revision ${item.publishedRevision} by ${item.publisher}</p>`:""}
        </details>
        <fieldset class="row template-commit proposal-actions">
          ${item.state==="pending"?html`<button class="primary" @click=${()=>act(()=>review(item))}>
            Review and preview</button>${reject(item)}`:""}
          ${item.dashboard?html`<button @click=${()=>go("design/"+item.dashboard)}>Open designer</button>`:""}
        </fieldset>
      </article>`)}
      <fieldset class="row template-commit proposal-actions">
        <button @click=${reload}>Reload inbox</button>
        ${offset?html`<button @click=${()=>act(()=>list(offset-pageSize))}>Newer</button>`:""}
        ${rows.length>pageSize?html`<button @click=${()=>act(()=>list(offset+pageSize))}>Older</button>`:""}
      </fieldset>`);
  }

  /** @param {Item} item */
  async function review(item){
    const result=await api("/proposals/"+item.id+"/review","POST",{},item.revision);
    if(signal.aborted)return;
    life.abort();
    life=new AbortController();
    const proposal=result.proposal,check=proposal.review,board=proposal.candidate;
    const current={...proposal,name:board.design.name};
    const design=board.design;
    /** @type {Item[]} */
    const pages=design.pages;
    const widgets=pages.flatMap(p=>p.sections.flatMap((/** @type {Item} */ s)=>s.widgets));
    /** @type {Item[]} */
    const inputs=proposal.input.pages.flatMap((/** @type {Item} */ page)=>page.widgets);
    /** @type {Item[]} */
    const metrics=result.metrics;
    const audience=result.anonymousViewer?"Project members. Visitor access requires separate approval":"Project members";
    show(html`${heading("Review proposal",html`<button @click=${reload}>Reload inbox</button>`)}
      <section class="panel template-review">
        <h2>${design.name}</h2>
        <p>Proposed by <strong>${proposal.subject}</strong> · ${date(proposal.submitted)}</p>
        <p>New draft · +${pages.length} pages · +${widgets.length} widgets · ${metrics.length} metric versions.
          Existing dashboards and access settings stay unchanged.</p>
        <p>${design.from?design.from+" until "+design.to+" (exclusive)":"Rolling 30 days"}
          · Preview checked ${date(check.at)}</p>
        <h3>Sources since submission</h3>
        <ul>${metrics.map((m,i)=>{
          const changes=sourceChanges(proposal.original[i],check.sources[i]);
          return html`<li>${m.name} · ${m.key} v${m.version} · ${m.aggregation} · ${m.unit}
            <div>${m.schema.name} · ${m.schema.timeZone} ·
              ${changes.length?html`<strong>${changes.join(" · ")}</strong>`:"Unchanged"}</div></li>`;
        })}</ul>
        ${inputs.some(w=>w.annotations?.length)||pages.some(p=>p.sections[0].blocks?.length)?html`
          <h3>Proposed explanations · Members only</h3>
          <p>Review the wording before publication. Only an editor can extend the audience in the designer.</p>
          ${inputs.map(w=>(w.annotations||[]).map((/** @type {Item} */ note)=>html`
            <p><b>${w.title} · ${eventCaption(note)}</b><br>${note.text}</p>`))}
          ${pages.map(p=>(p.sections[0].blocks||[]).map((/** @type {Item} */ block)=>html`
            <p><b>${p.name} · ${block.kind}</b><br>${block.text}</p>`))}
        `:""}
        <details><summary>Layout and bindings</summary>
          <ul>${inputs.map((w,i)=>html`<li>${w.title} → ${w.key} v${w.version}
            ${w.rightAxis?" · Right axis "+w.rightAxis.key+" v"+w.rightAxis.version:""}
            · ${widgets[i].type} · ${w.interval}${w.groupBy?" by "+w.groupBy:""}
            ${w.filter?" · Filter control for "+w.filter:""}${w.showGoal?" · Show target":""}
            ${w.comparePrevious?" · Compare previous period":""}
            ${w.layout?" · Fixed position":" · Automatic position"}</li>`)}</ul>
          <p>Request ${proposal.id} · Grant ${proposal.grant} · Review revision ${proposal.revision}</p>
        </details>
        <p><strong>Audience after publication</strong> · ${audience}. Adoption keeps the draft private.</p>
        <fieldset class="row template-commit proposal-actions">
          <button class="primary" @click=${()=>act(()=>decide(current,true))}>Adopt as draft</button>
          <button @click=${()=>act(()=>review(current))}>Revalidate</button>
          ${reject(current)}
          <button @click=${reload}>Cancel</button>
        </fieldset>
      </section>
      ${samplePages(ctx,pages,design.start)}`);
    fillSamples(ctx,board,widgets,metrics,result.readings,AbortSignal.any([signal,life.signal]),reload);
  }
  await list(0);
}
