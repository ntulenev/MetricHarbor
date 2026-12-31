import {nextRuns,projectedRuns} from "./review-calendar.js";
import {html,heading,all,date,table} from "./ui.js";
import {captureProblems,reviewLabel} from "./edition-data.js";
import {captureHelp,reportContext,usage} from "./edition-context.js";
import {download} from "./csv.js";
import {sharingWorksheet} from "./sharing-inventory.js";
import {projectPath} from "./routes.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Context} ctx @param {Item} item */
function currentSignals(ctx,item){
  if(!item.signals?.length)return "—";
  return html`<ul class="review-signals">${item.signals.map((/** @type {Item} */ s)=>html`
    <li>${s.title}<small>${s.metric} v${s.version}</small><small>${s.from} to ${s.to} (exclusive)</small>
      ${s.hasIssues?html`<a href=${projectPath(ctx.project.slug,"health/inbox")}>Delivery issue ${s.issue?.slice(0,8)}</a>`:""}
      ${s.hasAlerts?html` <a href=${projectPath(ctx.project.slug,"health/alerts")}>Alert since ${s.alertSince}</a>`:""}
    </li>`)}</ul>`;
}

/** @param {Context} ctx @param {Item[]} entries @param {boolean} drafts */
function rows(ctx,entries,drafts){
  const heads=["Report",drafts?"Captured":"Published","Status and capture coverage",...(drafts?["Current issues and alerts"]:[]),""];
  return entries.length?table(heads,entries.map(item=>[
    reportContext(item),date(item.at),html`<span>${item.status} <small>${item.incomplete?"Coverage incomplete":"Complete"}</small></span>`,
    ...(drafts?[currentSignals(ctx,item)]:[]),
    html`<button aria-label=${reviewLabel(item)} @click=${()=>ctx.run(async()=>{
      const {openReports}=await import("./reports.js");
      if(!ctx.signal.aborted)await openReports(ctx,item.dashboard,item.page,item.id,undefined,
        ()=>{if(!ctx.signal.aborted)ctx.refresh();});
    })}>${drafts?"Preview draft":"Open report"}</button>`
  ])):html`<p>${drafts?"No drafts awaiting review.":"No new report editions."}</p>`;
}

/** @param {Context} ctx */
export async function notices(ctx){
  const root="/reviews/notifications";
  const feed=await ctx.api(root);
  if(ctx.signal.aborted)return;
  ctx.show(html`${heading("Report updates",html`<button @click=${()=>ctx.go("overview")}>Dashboards</button>`)}
    <section class="panel work-form report-list">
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
  const [schedules,queue,boards,inventory,capacity]=await Promise.all([
    ctx.api("/reviews"),ctx.api("/reviews/inbox"),admin?all(ctx.api,"/dashboards/names"):[],
    admin?ctx.api("/sharing-inventory"):null,ctx.api("/reviews/capacity")]);
  /** @type {Set<string>} */
  const selectedBoards=new Set();
  /** @type {Item[]} */
  let views=[];
  /** @type {Item|undefined} */
  let publication;
  let dashboard="",selected="",frequency="monthly",loading=false,warning="";
  /** @param {string} id */
  const existing=id=>schedules.find((/** @type {Item} */ s)=>s.view===id);
  /** @param {string} id @param {string} cadence @param {boolean} enabled */
  async function change(id,cadence,enabled){
    try{
      await ctx.api("/reviews/"+id,"PUT",{frequency:cadence,enabled},existing(id)?.revision||1);
      ctx.refresh();
    }catch(error){
      if(/** @type {Item} */(error).code!=="report_capacity")throw error;
      warning="There is no room for all planned captures before current editions expire. "+
        "Reduce the frequency or pause another schedule.";
      draw();
    }
  }
  /** @param {string} board */
  async function selectBoard(board){
    dashboard=board;
    selected="";
    views=[];
    publication=undefined;
    warning="";
    loading=!!board;
    draw();
    if(board){
      try{
        const [list,source]=await Promise.all([ctx.api("/views?dashboard="+board),ctx.api("/dashboards/"+board)]);
        if(board!==dashboard)return;
        publication=source;
        views=list.filter((/** @type {Item} */ v)=>v.team);
      }finally{
        if(board===dashboard){loading=false;draw();}
      }
    }
  }
  function draw(){
    if(ctx.signal.aborted)return;
    const zone=ctx.project.zone||"UTC";
    const planned=nextRuns(new Date(),zone,frequency);
    const chosen=views.find(v=>v.id===selected);
    const page=publication?.design.pages.find((/** @type {Item} */ p)=>p.id===chosen?.page);
    const stale=chosen&&(!page||publication?.revision!==chosen.publication);
    const problems=page?captureProblems(page):[];
    const projected=projectedRuns(capacity,frequency,existing(selected)?.cadence);
    const excess=projected>capacity.limit;
    ctx.show(html`${heading("Report reviews",html`<button @click=${()=>ctx.go("health")}>Project health</button>`)}
      <section class="panel work-form report-list"><h2>Awaiting approval</h2>
      <p>Up to 100 recent drafts. Coverage reflects the original capture.
        Current alerts and delivery issues can change after capture.</p>
      ${rows(ctx,queue.items,true)}</section>
      <section class="panel work-form report-list"><h2>Schedules</h2>
      ${usage(capacity)}
      <p>Enabled schedules can create up to ${capacity.annual} drafts per year.
        Leave room for manual captures and corrections.</p>
      ${admin?html`<p>A schedule uses the team filters and replaces the view dates with the last completed week or month.
        The first draft is due immediately. Readers see editions only after approval.</p>
        <div class="schedule-form"><label>Dashboard<select .value=${dashboard}
          @change=${(/** @type {Event} */e)=>ctx.run(()=>selectBoard(/** @type {HTMLSelectElement} */(e.target).value))}>
          <option value="">Choose dashboard</option>${boards.map(b=>html`<option value=${b.id}>${b.name}</option>`)}
        </select></label>
        <label>Team view<select .value=${selected} ?disabled=${!views.length}
          @change=${(/** @type {Event} */e)=>{selected=/** @type {HTMLSelectElement} */(e.target).value;
            warning="";frequency=existing(selected)?.cadence.frequency||"monthly";draw();}}>
          <option value="">${loading?"Loading…":"Choose view"}</option>
          ${views.map(v=>html`<option value=${v.id}>${v.name}</option>`)}</select></label>
        <label>Frequency<select .value=${frequency}
          @change=${(/** @type {Event} */e)=>{frequency=/** @type {HTMLSelectElement} */(e.target).value;warning="";draw();}}>
          <option value="monthly">Monthly</option><option value="weekly">Weekly</option></select></label>
        <button class="primary" ?disabled=${!selected||stale||problems.length||excess||capacity.used>=capacity.limit}
          @click=${()=>ctx.run(()=>change(selected,frequency,true))}>
          ${existing(selected)?"Update and enable":"Schedule drafts"}</button></div>
        ${selected?html`<div role="status">
          <strong>${page?.name||"Page unavailable"} · ${projected} of ${capacity.limit} slots per year</strong>
          <p>${excess?"This exceeds the edition limit. Reduce the frequency or pause another schedule.":
            "This estimate covers scheduled drafts only. Existing editions may limit the available space."}</p>
          ${stale?html`<p>Review the team view on the current publication before enabling this schedule.</p>`:""}
          ${captureHelp(problems)}
          <small>Next two calendar boundaries · ${zone} · ${planned.join(" and ")}</small></div>`:""}
        ${warning?html`<p role="alert">${warning}</p>`:""}
        ${dashboard&&!loading&&!views.length?html`<p>Publish a team view for this dashboard to schedule it.</p>`:""}`:""}
        ${schedules.length?table(["Team view","Frequency","Status","Due dates",""],
          schedules.map((/** @type {Item} */ s)=>[s.name,s.cadence.frequency,
            html`<span>${s.status==="review"?"Review source or permissions":s.status}
              ${s.skipped?` · ${s.skipped} periods skipped`:""}
              ${s.attempts?` · ${s.attempts} attempts`:""}
              ${!s.cadence.enabled&&admin?html`<small>${s.status==="view deleted"?
                "Schedule a new team view to replace this one.":"Select the team view above to review and enable."}</small>`:""}</span>`,
            s.cadence.enabled?`${s.next} / ${s.following} · ${s.zone}`:"Paused",
            admin&&s.cadence.enabled?html`<button aria-label=${"Pause "+s.name}
              @click=${()=>ctx.run(()=>change(s.view,s.cadence.frequency,false))}>Pause</button>`:""
          ])):html`<p>No scheduled reports.</p>`}</section>
      ${inventory?sharingPreview(ctx,inventory,selectedBoards,draw):""}`);
  }
  draw();
}

/** @param {Context} ctx @param {Item} inventory @param {Set<string>} selected @param {()=>void} draw */
function sharingPreview(ctx,inventory,selected,draw){
  async function exportInventory(){
    const proposal=new Set(selected);
    const current=await ctx.api("/sharing-inventory","GET",undefined,undefined,ctx.signal);
    if(ctx.signal.aborted)return;
    download("sharing-inventory.csv",sharingWorksheet(ctx.project,inventory,proposal,current));
  }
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
    <div>
      <button @click=${()=>ctx.run(exportInventory)}>Download migration worksheet (CSV)</button>
      <p>Includes all published dashboards, your proposed selection and client types to check.
        Ask operators to identify anonymous consumers. Record owners, migration decisions and validation
        in the downloaded file. Keep the completed worksheet private.</p>
    </div>
    <label>Proposed approval list · ${approved.length} dashboards
      <textarea readonly rows="6" .value=${plan}></textarea></label>
  </details>`;
}
