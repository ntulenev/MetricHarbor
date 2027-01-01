import {html,date,table} from "./ui.js";
/** @import {Item} from "./ui.js" */

/** @param {Item} capacity @param {Map<string,string>} names */
export function capacityPlan(capacity,names){
  const plan=capacity.plan;
  if(!plan)return "";
  /** @param {Item} constraint/ */
  function conflict(constraint){
    if(!constraint)return "No projected conflict";
    return html`<strong>${date(constraint.at)}</strong>
      <div>${constraint.views.length} due · ${constraint.available} slot${constraint.available===1?"":"s"} available</div>
      <small>${constraint.views.map((/** @type {string} */ id)=>names.get(id)||id).join(" · ")}</small>`;
  }
  return html`<section class="capacity-plan" aria-label="Edition forecast">
    <strong>${capacity.limit-capacity.used} of ${capacity.limit} slots free</strong>
    <div>${plan.drafts} drafts · ${plan.published} published · ${plan.withdrawn} withdrawn</div>
    <small>Corrections already included · ${plan.corrections}</small>
    <p>${plan.runs} scheduled attempts over the next ${capacity.retentionDays} days.
      The annual planning limit allows up to ${capacity.annual} for these schedules.
      Manual captures and corrections also need space.</p>
    ${plan.constraint?html`<div role="status"><div>First run with insufficient space</div>
      ${conflict(plan.constraint)}</div>`:html`<p>${plan.runs?"No projected conflict with current schedules.":
        "No scheduled drafts in this period."}</p>`}
    ${plan.pauses.length?html`<details>
      <summary>What if I pause a schedule?</summary>
      <p>Each row shows one possible pause. Existing editions keep their slots until expiry.
        This preview leaves every schedule unchanged.</p>
      ${table(["Team view","Attempts removed","First conflict after pause"],
        plan.pauses.map((/** @type {Item} */ p)=>[names.get(p.view)||p.view,p.avoided,html`
          ${plan.constraint?(p.constraint?(p.constraint.at>plan.constraint.at?"Conflict delayed":"First conflict unchanged"):"Conflict resolved"):""}
          <div>${conflict(p.constraint)}</div>`]))}
    </details>`:""}
  </section>`;
}
