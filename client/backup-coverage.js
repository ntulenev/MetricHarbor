/** @import {Item} from "./ui.js" */

/** A historical success can survive a failed recheck or an expired package.
 * @param {Item} job @param {number} [now] */
export function recoveryCoverage(job,now=Date.now()){
  const full=job.operation==="backup";
  if(!full&&job.operation!=="configuration")return null;
  const last=job.last_verified_at||job.verified_at||null;
  const failed=job.verification_failed_at||null;
  const available=job.stage==="complete"&&job.eligible===true&&Date.parse(job.expires_at)>now;
  const verified=available&&!!job.verified_at&&!failed;
  const state=job.stage!=="complete"?job.stage:!available?"Recovery window closed":
    failed?"Verification failed":verified?"Verified":"Verification needed";
  const counts=job.result?.counts;
  return {last,failed,available,verified,state,
    scope:full?"Full project package":"Configuration only",
    includes:full?"Datasets, metrics, observations, import receipts and dashboard revisions.":
      "Definitions and published dashboard layouts. Restored layouts start as drafts.",
    omissions:(full?"":"Observations, receipts and draft history. ")+
      "Report editions, private decisions, schedules, active memberships, service grants and public links.",
    dashboards:counts?counts.dashboards??0:null,
    rows:full&&counts?counts.observations??0:null,
    cutoff:job.result?.cutoff||null};
}
