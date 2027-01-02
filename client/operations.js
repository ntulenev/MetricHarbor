import {notices} from "./operating-notices.js";
import {html,heading,date,all} from "./ui.js";
import {projectPath,projectLabels} from "./routes.js";
import {localBackup} from "./backup-coverage.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Context} ctx */
export async function operations(ctx){
  const loading=()=>ctx.show(html`<p role="status">Checking project health…</p>`);
  loading();
  const projects=(await all(ctx.api,"/projects")).filter(p=>!p.archived&&["admin","editor"].includes(p.role));
  /** @type {Item[]} */
  const rows=[];
  for(const p of projectLabels(projects)){
    if(ctx.signal.aborted)return;
    const admin=p.role==="admin";
    /** @param {string} path */
    const get=path=>ctx.api("/projects/"+p.id+path,"GET",undefined,undefined,ctx.signal);
    try{
      const [health,alerts,issues,proposals,backups,capacity,access,rules]=await Promise.all([
        get("/workspace/health"),get("/alerts"),get("/quality/issues?closed=false&cursor=0&limit=21"),
        get("/proposals?cursor=0&limit=21"),admin?get("/workspace/backups"):null,
        admin?get("/reviews/capacity"):null,admin?get("/workspace/access-review"):null,get("/quality/rules")
      ]);
      rows.push({p,health,alerts,issues,proposals,backups,capacity,access,rules});
    }catch{rows.push({unavailable:true});}
  }
  /** @param {Item} row */
  function project(row){
    if(row.unavailable)return html`<p class="panel">A project could not be checked. Refresh to retry.</p>`;
    const {p,health,alerts,issues,proposals,backups,capacity}=row;
    const datasets=/** @type {Item[]} */(health.datasets);
    const queue=/** @type {Item[]} */(row.rules).filter(r=>r.pendingPeriods>0);
    const missing=datasets.filter(d=>d.overdue||!d.last_imported_at);
    const incidents=alerts.filter((/** @type {Item} */ a)=>a.since);
    const pending=proposals.filter((/** @type {Item} */ a)=>a.state==="pending");
    /** @param {string} path */
    const link=path=>projectPath(p.slug,path);
    const verified=backups?localBackup(backups):null;
    return html`<article class="panel work-form">
      <div class="row"><h2><a href=${link("health")}>${p.name}</a></h2>
        <span>Last upload · ${date(p.lastImportedAt)}</span></div>
      <p>${datasets.length} datasets · ${missing.length} overdue or never delivered
        ${missing.map(d=>html`<a href=${link("health/"+d.id)}>${d.name} </a>`)}</p>
      <div class="row"><span>Pending reporting periods · ${queue.reduce((sum,r)=>sum+r.pendingPeriods,0)}</span>
        ${queue.map(r=>html`<a href=${link("health/"+r.dataset+"/window")}>
          ${datasets.find(d=>d.id===r.dataset)?.name||"Dataset"} · ${r.pendingPeriods} pending</a>`)}</div>
      <div class="row"><a href=${link("health/inbox")}>${issues.length>20?"20+":issues.length} unresolved issues</a>
        <a href=${link("health/alerts")}>${incidents.length} active alerts</a>
        <a href=${link("overview/proposals")}>${pending.length} pending in latest ${proposals.length} proposals</a></div>
      ${backups?html`<div class="row"><a href=${link("backups")}>${verified?
        "Verified local full backup · "+date(verified.verified_at):"No verified local full backup"}</a>
        <a href=${link("health/reviews")}>${capacity.used} of ${capacity.limit} editions · ${capacity.retentionDays} days</a></div>`:""}
    </article>`;
  }
  let days=1;
  const checked=new Date().toISOString();
  const draw=()=>ctx.show(html`${heading("Operations",html`<div class="row">
    <button @click=${()=>ctx.run(()=>operations(ctx))}>Refresh checks</button>
    <a class="button" href="/">Projects</a></div>`)}
    <p>Active projects you manage or edit · checked ${date(checked)}</p>
    <details class="panel work-form">
      <summary>Operator inbox · ${notices(rows,days).length} notices</summary>
      <div class="row">${[1,7].map(n=>html`<button aria-pressed=${String(days===n)}
        @click=${()=>{days=n;draw();}}>${n===1?"Daily":"Weekly"}</button>`)}</div>
      <p>Current work and grants expiring within a week, plus recent failures in the last ${days*24} hours.
        Open each project for its complete history.</p>
      ${rows.some(r=>r.unavailable)?html`<p role="alert">Incomplete summary. Refresh to retry unavailable projects.</p>`:""}
      ${rows.filter(r=>r.p).map(r=>html`
        ${r.issues.length>20||r.proposals.length>20?html`<p>${r.p.name} · Showing the first 21 issues or proposals.
          <a href=${projectPath(r.p.slug,"health/inbox")}>All issues</a> ·
          <a href=${projectPath(r.p.slug,"overview/proposals")}>All proposals</a></p>`:""}
        ${r.health.datasets.filter((/** @type {Item} */ d)=>d.issues?.length>=10)
          .map((/** @type {Item} */ d)=>html`<p>${r.p.name} · ${d.name} · Only the latest 10 failures are checked here.
            <a href=${projectPath(r.p.slug,"datasets/"+d.id+"/rejected")}>All rejected imports</a></p>`)}`)}
      ${notices(rows,days).map(n=>html`<p><a href=${projectPath(n.slug,n.path)}>${n.project} · ${n.text}</a>
        · ${n.owner} ${n.at?date(n.at):""}</p>`)}
    </details>
    ${rows.length?rows.map(project):html`<p>No active projects to manage.</p>`}`);
  draw();
}
