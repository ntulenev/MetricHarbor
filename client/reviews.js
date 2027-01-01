import {nextRuns,completedPeriod,reviewedSource,approval} from "./review-calendar.js";
import {html,heading,all,date,table} from "./ui.js";
import {captureProblems,editionReferences,reviewLabel} from "./edition-data.js";
import {captureHelp,reportContext,usage} from "./edition-context.js";
import {capacityPlan} from "./capacity-plan.js";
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
  const reference=editionReferences(entries);
  const heads=["Report",drafts?"Captured":"Published","Status and capture coverage",...(drafts?["Current issues and alerts"]:[]),""];
  return entries.length?table(heads,entries.map(item=>[
    reportContext(item,reference),date(item.at),html`<span>${item.status} <small>${item.incomplete?"Coverage incomplete":"Complete"}</small></span>`,
    ...(drafts?[currentSignals(ctx,item)]:[]),
    html`<button aria-label=${reviewLabel(item)} @click=${()=>ctx.run(async()=>{
      const {openReports}=await import("./reports.js");
      if(!ctx.signal.aborted)await openReports(ctx,item.dashboard,item.page,item.id,undefined,
        ()=>{if(!ctx.signal.aborted)ctx.refresh();});
    })}>${drafts?"Preview draft":"Open report"}</button>`
  ])):html`<p>${drafts?"No drafts awaiting review.":"No new report editions."}</p>`;
}

const PAGE_SIZE=50;

/** @param {Context} ctx @param {Item} feed @param {(cursor:number)=>Promise<void>} move */
function navigation(ctx,feed,move){
  if(!feed.cursor&&feed.nextCursor==null)return html`<p>${feed.total} total</p>`;
  return html`<div class="row">
    <button ?disabled=${!feed.cursor}
      @click=${()=>ctx.run(()=>move(Math.max(0,feed.cursor-PAGE_SIZE)))}>Newer</button>
    <span role="status">${feed.items.length?`${feed.cursor+1}–${feed.cursor+feed.items.length} of ${feed.total}`:
      `No further items · ${feed.total} total`}</span>
    <button ?disabled=${feed.nextCursor==null}
      @click=${()=>ctx.run(()=>move(feed.nextCursor))}>Older</button>
  </div>`;
}

/** @param {Context} ctx @param {number} [cursor] */
export async function notices(ctx,cursor=0){
  const root="/reviews/notifications";
  const feed=await ctx.api(root+"?cursor="+cursor+"&limit="+PAGE_SIZE);
  if(ctx.signal.aborted)return;
  ctx.show(html`${heading("Report updates",html`<button @click=${()=>ctx.go("overview")}>Dashboards</button>`)}
    <section class="panel work-form report-list">
      <p>Receive new published report editions here. This setting applies to your account in this project.</p>
      <button aria-pressed=${feed.subscribed} @click=${()=>ctx.run(async()=>{
        await ctx.api(root+"?enabled="+!feed.subscribed,"POST",{});
        await notices(ctx);
      })}>${feed.subscribed?"Stop updates":"Subscribe to reports"}</button>
      ${feed.subscribed?html`${navigation(ctx,feed,offset=>notices(ctx,offset))}${rows(ctx,feed.items,false)}`:""}
    </section>`);
}

/** @param {Context} ctx */
export async function reviews(ctx){
  const admin=ctx.project.role==="admin";
  let [schedules,queue,boards,inventory,capacity]=await Promise.all([
    ctx.api("/reviews"),ctx.api("/reviews/inbox?limit="+PAGE_SIZE),admin?all(ctx.api,"/dashboards/names"):[],
    admin?ctx.api("/sharing-inventory"):null,ctx.api("/reviews/capacity")]);
  /** @type {Set<string>} */
  const selectedBoards=new Set();
  /** @type {Item[]} */
  let views=[];
  /** @type {Item|undefined} */
  let publication;
  /** @type {Map<string,string>} */
  let names=new Map();
  let saving=false,checking=false,generation=0;
  /** @type {Item|undefined} */
  let proposal;
  const labels=new Map();
  function identify(){
    labels.clear();
    const available=new Map([...schedules.map((/** @type {Item} */ s)=>[s.view,s.name]),...views.map(v=>[v.id,v.name])]);
    for(const [id,name] of available){
      const ids=[...available.keys()].filter(key=>available.get(key)===name);
      const ref=ids.some(key=>id!==key&&id.slice(0,8)===key.slice(0,8))?id:id.slice(0,8);
      labels.set(id,ids.length>1?name+" · "+ref:name);
    }
  }
  async function preview(){
    const index=++generation;
    proposal=undefined;
    warning="";
    checking=!!selected;
    draw();
    if(!selected)return;
    const source=views.find(v=>v.id===selected);
    try{
      if(!source||publication?.revision!==source.publication)return;
      const result=await ctx.api("/reviews/"+selected+"/preview","POST",approval(frequency,source),existing(selected)?.revision||1);
      if(index===generation)proposal=result;
    }catch{
      if(index===generation)warning="Preview unavailable. Refresh the dashboard and check the team view.";
    }finally{
      if(index===generation){checking=false;draw()}
    }
  }
  /** @param {number} cursor */
  async function move(cursor){
    queue=await ctx.api("/reviews/inbox?limit="+PAGE_SIZE+"&cursor="+cursor);
    draw();
  }
  /** @param {string} board */
  async function load(board){
    const [list,source,metrics]=await Promise.all([ctx.api("/views?dashboard="+board),
      ctx.api("/dashboards/"+board),all(ctx.api,"/metrics?dashboard="+board)]);
    if(ctx.signal.aborted||board!==dashboard)return;
    publication=source;
    views=list.filter((/** @type {Item} */ v)=>v.team);
    names=new Map(metrics.flatMap(m=>m.schema.fields.map((/** @type {Item} */ f)=>[f.id,f.name])));
  }
  let dashboard="",selected="",frequency="monthly",loading=false,warning="";
  /** @param {string} id */
  const existing=id=>schedules.find((/** @type {Item} */ s)=>s.view===id);
  /** @param {string} id @param {string} cadence @param {boolean} enabled */
  async function change(id,cadence,enabled){
    const selectedView=views.find(view=>view.id===id);
    if(saving||enabled&&!selectedView)return;
    const before=enabled&&selectedView?reviewedSource(selectedView,publication,names):"";
    const previous=existing(id)?.revision||1;
    generation++;checking=false;
    saving=true;
    draw();
    try{
      const body=enabled&&selectedView?approval(cadence,selectedView):{frequency:cadence,enabled:false};
      await ctx.api("/reviews/"+id,"PUT",body,previous);
      ctx.refresh();
    }catch(error){
      proposal=undefined;
      const code=/** @type {Item} */(error).code;
      if(code==="stale_revision"||code==="not_found"){
        [schedules,capacity]=await Promise.all([ctx.api("/reviews"),ctx.api("/reviews/capacity"),
          ...(enabled?[load(dashboard)]:[])]);
        const latest=views.find(view=>view.id===id);
        const changed=enabled?(latest?reviewedSource(latest,publication,names):"Team view removed"):"";
        if(enabled&&!latest)selected="";
        warning="Nothing saved. Review the changes before confirming again. "+
          (before?`Previously reviewed: ${before}. Current: ${changed}. `:"")+
          (existing(id)?.revision!==previous&&existing(id)?
            `Schedule v${previous} → v${existing(id).revision} · ${existing(id).status}.`:"");
      }else if(code==="report_capacity"){
        [schedules,capacity]=await Promise.all([ctx.api("/reviews"),ctx.api("/reviews/capacity")]);
        warning="There is no room for all planned captures before current editions expire. "+
          "Reduce the frequency or pause another schedule.";
      }else throw error;
    }finally{
      saving=false;
      draw();
    }
  }
  /** @param {string} board */
  async function selectBoard(board){
    generation++;checking=false;proposal=undefined;
    dashboard=board;
    selected="";
    views=[];
    publication=undefined;
    warning="";
    loading=!!board;
    draw();
    if(board){
      try{
        await load(board);
      }finally{
        if(board===dashboard){loading=false;draw();}
      }
    }
  }
  function draw(){
    if(ctx.signal.aborted)return;
    const zone=ctx.project.zone||"UTC";
    const now=new Date();
    const planned=nextRuns(now,zone,frequency);
    const [from,to]=completedPeriod(now,zone,frequency);
    const chosen=views.find(v=>v.id===selected);
    const page=publication?.design.pages.find((/** @type {Item} */ p)=>p.id===chosen?.page);
    const stale=chosen&&(!page||publication?.revision!==chosen.publication);
    const problems=page?captureProblems(page):[];
    identify();
    const excess=proposal&&proposal.annual>capacity.limit;
    ctx.show(html`${heading("Report reviews",html`<button @click=${()=>ctx.go("health")}>Project health</button>`)}
      <section class="panel work-form report-list"><h2>Awaiting approval</h2>
      <p>Coverage reflects the original capture. Current alerts and delivery issues can change after capture.</p>
      ${navigation(ctx,queue,move)}
      ${rows(ctx,queue.items,true)}</section>
      <section class="panel work-form report-list"><h2>Schedules</h2>
      ${usage(capacity)}
      ${capacityPlan(capacity,labels)}
      ${admin?html`<p>A schedule uses the team filters and replaces the view dates with the last completed week or month.
        The first draft is due immediately unless this period was already captured. Readers see editions only after approval.</p>
        <div class="schedule-form"><label>Dashboard<select .value=${dashboard} ?disabled=${saving}
          @change=${(/** @type {Event} */e)=>ctx.run(()=>selectBoard(/** @type {HTMLSelectElement} */(e.target).value))}>
          <option value="">Choose dashboard</option>${boards.map(b=>html`<option value=${b.id}>${b.name}</option>`)}
        </select></label>
        <label>Team view<select .value=${selected} ?disabled=${saving||!views.length}
          @change=${(/** @type {Event} */e)=>{selected=/** @type {HTMLSelectElement} */(e.target).value;
            warning="";frequency=existing(selected)?.cadence.frequency||"monthly";ctx.run(preview);}}>
          <option value="">${loading?"Loading…":"Choose view"}</option>
          ${views.map(v=>html`<option value=${v.id} ?selected=${selected===v.id}>${labels.get(v.id)}</option>`)}</select></label>
        <label>Frequency<select .value=${frequency} ?disabled=${saving}
          @change=${(/** @type {Event} */e)=>{frequency=/** @type {HTMLSelectElement} */(e.target).value;ctx.run(preview);}}>
          <option value="monthly">Monthly</option><option value="weekly">Weekly</option></select></label>
        <button class="primary" ?disabled=${saving||!chosen||stale||problems.length||excess||!proposal||!!proposal.plan.constraint}
          @click=${()=>ctx.run(()=>change(selected,frequency,true))}>
          ${existing(selected)?"Update and enable":"Schedule drafts"}</button></div>
        ${chosen?html`<div role="status">
          <strong>${reviewedSource(chosen,publication,names)}</strong>
          <p>Latest complete period · ${from} to ${to} (exclusive) · ${zone}</p>
          ${checking?"Checking the proposed schedule…":proposal?html`
          <strong>With this change · ${proposal.plan.runs} planned attempts · annual budget ${proposal.annual} / ${capacity.limit}</strong>
          <p>${excess?"Annual budget exceeded. Reduce frequency or pause another schedule.":
            proposal.plan.constraint?"First insufficient space · "+date(proposal.plan.constraint.at):
            "The proposed schedule fits current capacity. Saving rechecks availability."}</p>`:""}
          ${stale?html`<p>Review the team view on the current publication (v${publication?.revision}) before enabling this schedule.</p>`:""}
          ${captureHelp(problems)}
          <small>Next two calendar boundaries · ${zone} · ${planned.join(" and ")}</small></div>`:""}
        ${warning?html`<p role="alert">${warning}</p>`:""}
        ${dashboard&&!loading&&!views.length?html`<p>Publish a team view for this dashboard to schedule it.</p>`:""}`:""}
        ${schedules.length?table(["Team view","Frequency","Status","Next cutoffs",""],
          schedules.map((/** @type {Item} */ s)=>[labels.get(s.view),s.cadence.frequency,
            html`<span>${s.status==="review"?"Review source or permissions":s.status}
              ${s.skipped?` · ${s.skipped} periods skipped`:""}
              ${s.attempts?` · ${s.attempts} attempts`:""}
              ${!s.cadence.enabled&&admin?html`<small>${s.status==="view deleted"?
                "Schedule a new team view to replace this one.":"Select the team view above to review and enable."}</small>`:""}</span>`,
            s.cadence.enabled?`${s.next} / ${s.following} · ${s.zone}`:"Paused",
            admin&&s.cadence.enabled?html`<button ?disabled=${saving} aria-label=${"Pause "+labels.get(s.view)}
              @click=${()=>ctx.run(()=>change(s.view,s.cadence.frequency,false))}>Pause</button>`:""
          ])):html`<p>No scheduled reports.</p>`}
        ${schedules.some((/** @type {Item} */ s)=>s.status==="view deleted")?
          html`<small>Showing up to 25 recently retired schedules.</small>`:""}</section>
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
