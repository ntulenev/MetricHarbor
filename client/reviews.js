import {html,heading,all,date,table} from "./ui.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Context} ctx @param {Item[]} entries @param {boolean} drafts */
function rows(ctx,entries,drafts){
  const path="#"+ctx.project.id+"/health/";
  return entries.length?table(["Report",drafts?"Captured":"Published","Status",""],entries.map(item=>[
    item.title,date(item.at),html`<div>${item.incomplete?"Coverage incomplete":"Captured"}</div>
      ${item.hasIssues?html`<a href=${path+"inbox"}>Delivery issues</a>`:""}
      ${item.hasAlerts?html` <a href=${path+"alerts"}>Active alerts</a>`:""}`,
    html`<button @click=${()=>ctx.run(async()=>{
      const {openReports}=await import("./reports.js");
      if(!ctx.signal.aborted)await openReports(ctx,item.dashboard,item.page,item.id,undefined,
        ()=>{if(!ctx.signal.aborted)ctx.refresh();});
    })}>${drafts?"Review":"Open"}</button>`
  ])):html`<p>${drafts?"No drafts awaiting review.":"No new report editions."}</p>`;
}

/** @param {Context} ctx */
export async function notices(ctx){
  const root="/reviews/notifications";
  const feed=await ctx.api(root);
  if(ctx.signal.aborted)return;
  ctx.show(html`${heading("Report updates",html`<button @click=${()=>ctx.go("overview")}>Dashboards</button>`)}
    <section class="panel work-form">
      <p>Receive new published report editions here. This setting applies to your account in this project.</p>
      <button aria-pressed=${feed.subscribed} @click=${()=>ctx.run(async()=>{
        await ctx.api(root+"?enabled="+!feed.subscribed,"POST",{});
        await notices(ctx);
      })}>${feed.subscribed?"Stop updates":"Subscribe to reports"}</button>
      ${feed.subscribed?rows(ctx,feed.items,false):""}
    </section>`);
}

/** @param {Context} ctx */
export async function reviews(ctx){
  const admin=ctx.project.role==="admin";
  const [schedules,queue,boards,inventory]=await Promise.all([ctx.api("/reviews"),ctx.api("/reviews/inbox"),
    admin?all(ctx.api,"/dashboards/names"):[],admin?ctx.api("/sharing-inventory"):null]);
  /** @type {Set<string>} */
  const selectedBoards=new Set();
  /** @type {Item[]} */
  let views=[];
  let dashboard="",selected="",frequency="monthly",loading=false;
  /** @param {string} id */
  const existing=id=>schedules.find((/** @type {Item} */ s)=>s.view===id);
  /** @param {string} id @param {string} cadence @param {boolean} enabled */
  async function change(id,cadence,enabled){
    await ctx.api("/reviews/"+id,"PUT",{frequency:cadence,enabled},existing(id)?.revision||1);
    ctx.refresh();
  }
  /** @param {string} board */
  async function selectBoard(board){
    dashboard=board;
    selected="";
    views=[];
    loading=!!board;
    draw();
    if(board){
      try{
        const list=await ctx.api("/views?dashboard="+board);
        if(board===dashboard)views=list.filter((/** @type {Item} */ v)=>v.team);
      }finally{
        if(board===dashboard){loading=false;draw();}
      }
    }
  }
  function draw(){
    if(ctx.signal.aborted)return;
    const zone=ctx.project.zone||"UTC";
    const planned=nextRuns(new Date(),zone,frequency);
    ctx.show(html`${heading("Report reviews",html`<button @click=${()=>ctx.go("health")}>Project health</button>`)}
      <section class="panel work-form"><h2>Awaiting approval</h2>
      <p>Up to 100 recent drafts. Delivery issues and alerts refer to the current source dashboard.</p>
      ${rows(ctx,queue.items,true)}</section>
      <section class="panel work-form"><h2>Schedules</h2>
      ${admin?html`<p>A schedule uses the team filters and replaces the view dates with the last completed week or month.
        The first draft is due immediately. Readers see editions only after approval.</p>
        <div class="row"><label>Dashboard<select .value=${dashboard}
          @change=${(/** @type {Event} */e)=>ctx.run(()=>selectBoard(/** @type {HTMLSelectElement} */(e.target).value))}>
          <option value="">Choose dashboard</option>${boards.map(b=>html`<option value=${b.id}>${b.name}</option>`)}
        </select></label>
        <label>Team view<select .value=${selected} ?disabled=${!views.length}
          @change=${(/** @type {Event} */e)=>{selected=/** @type {HTMLSelectElement} */(e.target).value;
            frequency=existing(selected)?.cadence.frequency||"monthly";draw();}}>
          <option value="">${loading?"Loading…":"Choose view"}</option>
          ${views.map(v=>html`<option value=${v.id}>${v.name}</option>`)}</select></label>
        <label>Frequency<select .value=${frequency}
          @change=${(/** @type {Event} */e)=>{frequency=/** @type {HTMLSelectElement} */(e.target).value;draw();}}>
          <option value="monthly">Monthly</option><option value="weekly">Weekly</option></select></label>
        <button class="primary" ?disabled=${!selected} @click=${()=>ctx.run(()=>change(selected,frequency,true))}>
          ${existing(selected)?"Update and enable":"Schedule drafts"}</button></div>
        <small>Next two calendar boundaries · ${zone} · ${planned.join(" and ")}</small>
        ${dashboard&&!loading&&!views.length?html`<p>Publish a team view for this dashboard to schedule it.</p>`:""}`:""}
        ${schedules.length?table(["Team view","Frequency","Status","Due dates",""],
          schedules.map((/** @type {Item} */ s)=>[s.name,s.cadence.frequency,
            html`${s.status==="review"?"Review source or permissions":s.status}
              ${s.skipped?` · ${s.skipped} periods skipped`:""}
              ${s.attempts?` · ${s.attempts} attempts`:""}`,
            s.cadence.enabled?`${s.next} / ${s.following} · ${s.zone}`:"Paused",
            admin&&s.cadence.enabled?html`<button @click=${()=>ctx.run(()=>change(s.view,s.cadence.frequency,false))}>Pause</button>`:""
          ])):html`<p>No scheduled reports.</p>`}</section>
      ${inventory?sharingPreview(inventory,selectedBoards,draw):""}`);
  }
  draw();
}

/** @param {Date} time @param {string} zone @param {string} cadence */
export function nextRuns(time,zone,cadence){
  const day=new Intl.DateTimeFormat("sv-SE",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit"}).format(time);
  const local=new Date(day+"T00:00:00Z");
  const weekly=cadence==="weekly";
  if(weekly)local.setUTCDate(local.getUTCDate()-(local.getUTCDay()+6)%7);
  else local.setUTCDate(1);
  return [1,2].map(()=>{
    if(weekly)local.setUTCDate(local.getUTCDate()+7);
    else local.setUTCMonth(local.getUTCMonth()+1);
    return local.toISOString().slice(0,10);
  });
}

/** @param {Item} inventory @param {Set<string>} selected @param {()=>void} draw */
function sharingPreview(inventory,selected,draw){
  /** @type {Item[]} */
  const publications=inventory.dashboards;
  const byId=new Map(publications.map(p=>[p.dashboard,p.name]));
  const approved=publications.filter(p=>selected.has(p.dashboard));
  const plan=JSON.stringify({revision:inventory.revision,publications:approved.map(p=>({
    dashboard:p.dashboard,revision:p.revision
  }))},null,2);
  return html`<details class="panel work-form">
    <summary>Public sharing inventory · ${inventory.enabled?"Sharing enabled":"Private project"}</summary>
    <p>Preview a proposed list of public dashboards. Selecting rows changes no permissions.
      Cross-dashboard links require both publications. Review record links and client usage before cutover.</p>
    ${table(["Include","Publication","Widgets","Metric versions","Record links","Other dashboards"],
      publications.map(p=>[html`<input type="checkbox" aria-label=${"Include "+p.name}
        .checked=${selected.has(p.dashboard)} @change=${()=>{
          if(selected.has(p.dashboard))selected.delete(p.dashboard);else selected.add(p.dashboard);
          draw();
        }}>`,p.name+" · v"+p.revision,p.widgets,p.metrics,p.records,
        p.targets.map((/** @type {string} */id)=>(byId.get(id)||"Unavailable")+
          (selected.has(id)?"":" (excluded)")).join(", ")||"—"]))}
    <p>Inventory visitor bookmarks, public v1 dashboard and widget requests, and direct metric queries
      with their owners. Anonymous clients cannot be identified from membership records.</p>
    <label>Proposed approval list · ${approved.length} dashboards
      <textarea readonly rows="6" .value=${plan}></textarea></label>
  </details>`;
}
