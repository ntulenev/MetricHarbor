/** @import {Item} from "./ui.js" */

/** @param {Item[]} rows @param {number} days @param {number} [now] */
export function notices(rows,days,now=Date.now()){
  const start=now-days*86400000;
  /** @type {Item[]} */
  const items=[];
  for(const {p,health,alerts,issues,backups,access,proposals} of rows){
    if(!p)continue;
    /** @param {string} path @param {string} text @param {string} [at] @param {string} [owner] */
    function add(path,text,at,owner){
      const person=health.owners.find((/** @type {Item} */ o)=>o.id===owner)?.name;
      items.push({project:p.name,slug:p.slug,path,text,at,owner:person||p.admins.join(", ")||"Unassigned"});
    }
    for(const d of health.datasets){
      if(d.owner_id&&!health.owners.some((/** @type {Item} */ o)=>o.id===d.owner_id))
        add("health/"+d.id+"/delivery",d.name+(p.role==="admin"?
          " · reassign delivery owner":" · contact an administrator to reassign the owner"));
      if(d.overdue||!d.last_imported_at)add("health/"+d.id,d.name+" · delivery needed",undefined,d.owner_id);
      for(const event of d.issues||[])if(Date.parse(event.at)>=start)
        add("datasets/"+d.id+"/"+event.batch_id,d.name+" · "+event.status+" · "+event.rejected+" rejected",
          event.at,d.owner_id);
    }
    const seen=new Set();
    for(const issue of issues){
      if(seen.has(issue.id))continue;
      seen.add(issue.id);
      const dataset=health.datasets.find((/** @type {Item} */ d)=>d.id===issue.dataset);
      add("health/inbox/"+issue.id,(dataset?.name||"Retired dataset")+" · "+
        issue.evidence.status.replaceAll("_"," ")+" · "+issue.evidence.window.start,
        undefined,issue.assignee??dataset?.owner_id);
    }
    for(const watch of alerts)if(watch.since)add("health/alerts",watch.name+" · "+watch.state,watch.since,watch.assignee);
    for(const grant of access?.grants||[])if(!grant.revoked&&Date.parse(grant.expires)<=now+7*86400000)
      add("integrations",grant.subject+(Date.parse(grant.expires)>now?" · expiring":" · expired"),grant.expires);
    for(const job of backups?.jobs||[])if(job.stage==="failed"&&Date.parse(job.created_at)>=start||
      Date.parse(job.verification_failed_at)>=start)
      add("backups",job.operation+" · failed",job.verification_failed_at||job.created_at);
    for(const proposal of proposals)if(proposal.state==="pending")
      add("overview/proposals",proposal.name+" · awaiting review",proposal.submitted);
  }
  return items;
}
