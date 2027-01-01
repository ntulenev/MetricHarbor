import {html,date} from "./ui.js";
import {asList} from "./filter-values.js";
import {reportTitle,selectionText} from "./edition-data.js";
/** @import {Item} from "./ui.js" */

/** @param {Item} item @param {(id:string)=>string} reference */
export function reportContext(item,reference){
  return html`<div><strong>${reportTitle(item)}</strong>
    <small>${item.from} to ${item.to} (exclusive) · Publication ${item.publication}</small>
    <small>${selectionText(item)}</small>
    <small>${item.previous?"Correction of "+reference(item.previous)+" · ":""}Edition ${reference(item.id)}</small></div>`;
}

/** @param {Item} source */
export function appliedScope(source){
  return html`<strong>Applied selection</strong>
    ${source.scope?.length?html`<ul>${source.scope.map((/** @type {Item} */ field)=>html`
      <li>${field.label} · ${field.value?asList(field.value).join(" or "):"All"}
        · ${field.linked} of ${field.total} widgets linked</li>`)}</ul>`:html`<p>All page values</p>`}
    ${source.fixed?.length?html`<details><summary>Fixed dates on ${source.fixed.length} widgets</summary>
      <ul>${source.fixed.map((/** @type {Item} */ w)=>html`<li>${w.title} · ${w.from} to ${w.to} (exclusive)</li>`)}</ul>
    </details>`:""}`;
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
