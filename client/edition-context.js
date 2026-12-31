import {html,date} from "./ui.js";
import {reportTitle} from "./edition-data.js";
/** @import {Item} from "./ui.js" */

/** @param {Item} item */
export function reportContext(item){
  return html`<div><strong>${reportTitle(item)}</strong>
    <small>${item.from} to ${item.to} (exclusive) · Publication ${item.publication}</small>
    <small>${item.previous?"Correction of "+item.previous.slice(0,8)+" · ":""}Edition ${item.id.slice(0,8)}</small></div>`;
}

/** @param {string[]} issues */
export function captureHelp(issues){
  return issues.length?html`<div role="status">
    <strong>This page cannot be captured.</strong>
    <ul>${issues.map(issue=>html`<li>${issue}</li>`)}</ul>
    <p>Create a summary page with up to 16 aggregate widgets. Keep tables, rankings,
      hourly data, planning sections and dual axes on a separate page.</p>
    </div>`:"";
}

/** @param {Item} capacity */
export function usage(capacity){
  return html`<p>${capacity.used} of ${capacity.limit} editions in use, including drafts and withdrawals.
    Each edition is retained for ${capacity.retentionDays} days.
    ${capacity.firstExpiry?"Next expiry · "+date(capacity.firstExpiry):""}
    ${capacity.used>=capacity.limit?html`<strong>Wait for an edition to expire before capturing another.</strong>`:""}</p>`;
}
