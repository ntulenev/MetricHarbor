import {html,render,heading,select,submit,all,date} from "./ui.js";
import {finding} from "./quality.js";
import {repeat} from "lit-html/directives/repeat.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Context} ctx */
export async function inbox(ctx){
  const closed=ctx.sub==="closed",active=!ctx.project.archived;
  const focused=!closed&&ctx.sub;
  const path="#"+ctx.project.id+"/";
  const [sets,report]=await Promise.all([all(ctx.api,"/datasets"),ctx.api("/workspace/health")]);
  const members=/** @type {Item[]} */(report.owners);
  const size=10;
  let generation=0;
  /** @param {string} id */
  const member=id=>id?members.find(m=>m.id===id)?.name||"Former member":"Unassigned";
  /** @param {Item} issue @param {Item} body */
  async function change(issue,body){
    await ctx.api("/quality/issues/"+issue.id,"PUT",body,issue.revision);
    ctx.refresh();
  }
  /** @param {Item} i @param {HTMLElement} target @param {number} cursor */
  async function timeline(i,target,cursor){
    const limit=10;
    const entries=/** @type {Item[]} */(await ctx.api("/quality/issues/"+i.id+"/history?cursor="+cursor+"&limit="+(limit+1)));
    if(ctx.signal.aborted||!target.isConnected)return;
    /** @param {number} offset */
    const move=offset=>ctx.run(()=>timeline(i,target,offset));
    render(html`<ol class="quality-log">${entries.slice(0,limit).map(e=>html`<li>
      <strong>${e.kind}</strong> · ${e.actor?member(e.actor):"System"} · ${date(e.at)}
      <div>${e.kind==="assign"?member(e.assignee):e.comment||finding(e.finding)}</div>
    </li>`)}</ol>
    ${cursor||entries.length>limit?html`<div class="row">
      <button ?disabled=${!cursor} @click=${()=>move(cursor-limit)}>Newer changes</button>
      <button ?disabled=${entries.length<=limit} @click=${()=>move(cursor+limit)}>Older changes</button>
    </div>`:""}`,target);
  }
  /** @param {Item} i @param {HTMLElement} target @param {number} offset */
  async function affected(i,target,offset){
    const result=await ctx.api("/workspace/migration-panel?dataset="+i.dataset+"&impact="+offset);
    if(ctx.signal.aborted||!target.isConnected)return;
    const bindings=/** @type {Item[]} */(result.impact).filter(w=>w.published||w.draft);
    /** @param {number} next */
    const move=next=>ctx.run(()=>affected(i,target,next));
    render(html`${bindings.length?html`<ul>${bindings.map(w=>html`<li>
      <a href=${path+(w.published?"overview":"design")+"/"+w.dashboard}>${w.name}</a>
      · ${w.code} v${w.version} · ${w.published?"Published":"Draft"}
    </li>`)}</ul>`:html`<p>No current dashboards in these bindings.</p>`}
    ${offset||result.moreImpact?html`<div class="row">
      <button ?disabled=${!offset} @click=${()=>move(offset-25)}>Previous bindings</button>
      <button ?disabled=${!result.moreImpact} @click=${()=>move(offset+25)}>Next bindings</button>
    </div>`:""}`,target);
  }
  /** @param {Item} i */
  function card(i){
    const data=sets.find(d=>d.id===i.dataset);
    const e=i.evidence;
    /** @param {(item:Item,target:HTMLElement,offset:number)=>Promise<void>} fn */
    const load=fn=>(/** @type {Event} */ event)=>{
      const details=/** @type {HTMLDetailsElement} */(event.currentTarget);
      const target=/** @type {HTMLElement} */(details.querySelector(".quality-content"));
      if(details.open)ctx.run(()=>fn(i,target,0));
    };
    return html`<article class="panel work-form quality-card" data-state=${i.state}>
      <div class="row"><strong class="quality-state">${i.state}</strong>
        <span>${i.rule.period==="daily"?"Day":i.rule.period==="monthly"?"Month":"Week"} starting ${e.window.start} · ${data?.timeZone}</span></div>
      <h2>${data?.name} · ${finding(e.status)}</h2>
      <p>${e.rows} observations · minimum ${i.rule.minimumRows} · due ${date(e.window.due)}</p>
      ${e.missing.length?html`<p><b>Missing ${i.rule.groupField}</b> · ${e.missing.join(", ")}</p>`:""}
      <div class="row">
        <a href=${path+"datasets/"+i.dataset}>Dataset</a>
        ${e.batch?html`<a href=${path+"datasets/"+i.dataset+"/"+e.batch}>Review receipt</a>`:""}
        ${active&&!data?.archived?html`<a href=${path+"health/"+i.dataset}>Review observations</a>`:""}
      </div>
      <details @toggle=${load(affected)}><summary>Affected dashboards</summary>
        <div class="quality-content" aria-live="polite">Loading…</div></details>
      <div class="row"><strong>${member(i.assignee)}</strong><small>Updated ${date(i.updated)}</small>
        ${active&&i.state==="open"?html`<button @click=${()=>ctx.run(()=>change(i,{action:"acknowledge"}))}>
          Acknowledge</button>`:""}
      </div>
      ${active&&["open","acknowledged"].includes(i.state)?html`<details><summary>Assign or add a private note</summary>
        <form class="row" @submit=${submit(ctx,async d=>{
          const assignee=d.assignee||null;
          if(assignee===(i.assignee||null))throw Error("Select a different assignee.");
          await change(i,{action:"assign",assignee});
        })}>
          ${select("Assigned to","assignee",[["","Unassigned"],...members.map(m=>[m.id,m.name])],i.assignee||"")}
          <button>Save assignment</button>
        </form>
        <form class="row" @submit=${submit(ctx,async d=>{
          if(!d.note.trim())throw Error("Enter a note.");
          await change(i,{action:"comment",comment:d.note.trim()});
        })}>
          <label>Private note<textarea name="note" rows="2" required maxlength="1000"></textarea></label>
          <button>Add note</button>
        </form>
      </details>`:""}
      <details @toggle=${load(timeline)}><summary>Issue history</summary>
        <div class="quality-content" aria-live="polite">Loading…</div></details>
    </article>`;
  }
  /** @param {number} offset */
  async function list(offset){
    const ticket=++generation;
    const items=/** @type {Item[]} */(focused?[await ctx.api("/quality/issues/"+focused)]:
      await ctx.api("/quality/issues?closed="+closed+"&cursor="+offset+"&limit="+(size+1)));
    if(ctx.signal.aborted||ticket!==generation)return;
    ctx.show(html`${heading("Quality inbox",html`<a href=${path+"health"}>Project health</a>`)}
      <nav class="row quality-switch" aria-label="Issue status">
        <a href=${path+"health/inbox"} aria-current=${closed||focused?"false":"page"}>Active</a>
        <a href=${path+"health/inbox/closed"} aria-current=${closed?"page":"false"}>History</a>
        ${active?html`<button class="primary" @click=${()=>ctx.run(async()=>{
          await ctx.api("/quality/check","POST",{});
          ctx.refresh();
        })}>Check now</button>`:""}
      </nav>
      ${focused?html`<p>Selected issue · <a href=${path+"health/inbox"}>Show all active issues</a></p>`:""}
      ${items.length?repeat(items.slice(0,size),i=>i.id+"-"+i.revision,card):html`<p class="panel">${closed?"No closed issues.":
        "No active issues. Manage reporting windows in Project health."}</p>`}
      ${offset||items.length>size?html`<div class="row">
        <button ?disabled=${!offset} @click=${()=>ctx.run(()=>list(offset-size))}>Previous</button>
        <span>Page ${offset/size+1}</span>
        <button ?disabled=${items.length<=size} @click=${()=>ctx.run(()=>list(offset+size))}>Next</button>
      </div>`:""}`);
  }
  await list(0);
}
