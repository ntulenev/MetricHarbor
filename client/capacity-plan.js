import {html,date,table} from "./ui.js";
/** @import {Item} from "./ui.js" */

/** @param {Item} capacity @param {Item[]} schedules */
export function capacityPlan(capacity,schedules){
  const plan=capacity.plan;
  if(!plan)return "";
  const names=new Map(schedules.map(s=>[s.view,s.name]));
  /** @param {string} id */
  function label(id){
    const name=names.get(id)||"Schedule";
    return schedules.filter(s=>s.name===name).length>1?name+" · "+id.slice(0,8):name;
  }
  /** @param {Item} constraint */
  function conflict(constraint){
    if(!constraint)return "No projected conflict";
    return html`<strong>${date(constraint.at)}</strong>
      <div>${constraint.views.length} due · ${constraint.available} slots available</div>
      <small>${constraint.views.map(label).join(" · ")}</small>`;
  }
  return html`<section class="capacity-plan" aria-label="Edition forecast">
    <strong>${capacity.limit-capacity.used} of ${capacity.limit} slots free</strong>
    <div>${plan.drafts} drafts · ${plan.published} published · ${plan.withdrawn} withdrawn</div>
    <small>Corrections already included · ${plan.corrections}</small>
    <p>${plan.runs} drafts scheduled over the next ${capacity.retentionDays} days.
      The annual planning limit allows up to ${capacity.annual} for these schedules.
      Manual captures and corrections also need space.</p>
    ${plan.constraint?html`<div role="status"><div>First run with insufficient space</div>
      ${conflict(plan.constraint)}</div>`:html`<p>${plan.runs?"No projected conflict with current schedules.":
        "No scheduled drafts in this period."}</p>`}
    ${plan.pauses.length?html`<details>
      <summary>What if I pause a schedule?</summary>
      <p>Each row shows one possible pause. Existing editions keep their slots until expiry.
        This preview leaves every schedule unchanged.</p>
      ${table(["Team view","Drafts avoided","First conflict after pause"],
        plan.pauses.map((/** @type {Item} */ p)=>[label(p.view),p.avoided,conflict(p.constraint)]))}
    </details>`:""}
  </section>`;
}
