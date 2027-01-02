import {html,render,date} from "./ui.js";
import {reportTitle,selectionText,captureState,hasGroups,reportGroup} from "./edition-data.js";
import {calculationText} from "./edition-table.js";
import {changeSummary} from "./edition-summary.js";
import {filters,reviewReadings} from "./edition-layout.js";
import {evidence,differenceText} from "./edition-compare.js";
import {goalSummary} from "./goals.js";
import {rateLabel} from "./rates.js";
/** @import {Item} from "./ui.js" */

/** @param {Item} edition @param {string} label */
function stamp(edition,label){
  return html`<div class="paper-stamp">
    <strong>${label} · ${edition.selection.from} to ${edition.selection.to} (exclusive)</strong>
    <div>${captureState(edition).label} · Captured ${date(edition.capturedAt)} · Publication ${edition.publication}</div>
    <div>Edition ${edition.id}${edition.previous?html`<br>Correction of ${edition.previous}`:""}</div>
    ${edition.incomplete?html`<p><b>Incomplete</b> · ${edition.reason||"Review missing or stale data."}</p>`:""}
  </div>`;
}

/** @param {Item} item @param {string} label */
function source(item,label){
  const {data}=item;
  return html`<div>${label}${data.from} to ${data.to} (exclusive) · ${data.timeZone}
    · ${data.stale?"Stale · ":""}Last delivery ${date(data.lastImportedAt)}</div>
    ${data.goal?html`<div>${goalSummary(data)}</div>`:""}
    ${data.previous?html`<div>Reference · ${data.previous.from} to ${data.previous.to} (exclusive)
      · ${data.previous.exactValue??"No value"} ${data.unit}${data.previous.missingSummand?" · Partial sum":""}</div>`:""}`;
}

/** @param {Item} item @param {string} label */
function trend(item,label){
  const {data}=item;
  if(!data.sparkline?.length)return "";
  return html`<table class="paper-trend"><thead>
    <tr><th>${label}${item.title} · Daily trend</th><th>Exact value · ${data.unit}</th></tr>
  </thead><tbody>
    ${data.sparkline.map((/** @type {Item} */ point)=>html`<tr>
      <td>${point.date}</td>
      <td>${point.exactValue??"No value"}${point.missingSummand?" · Partial sum":""}${point.rate?html`<div>${rateLabel(point.rate)}</div>`:""}</td>
    </tr>`)}
  </tbody></table>`;
}

/** @param {Item} item @param {Item|undefined} baseline @param {Item[]} [delta] */
function section(item,baseline,delta){
  const {data,presentation}=item;
  const grouped=hasGroups(item)??(baseline?hasGroups(baseline):null);
  const scope=filters(data);
  const dates=item.calculation?.analysis?.holidays;
  /** @type {Item[]} */
  const rows=delta??data.points.map((/** @type {Item} */ point)=>
    ({point,after:point.exactValue,later:point.date,afterRate:point.rate,afterPartial:point.missingSummand}));
  let min=0,max=0;
  for(const row of rows){
    min=Math.min(min,Number(row.before??0),Number(row.after??0));
    max=Math.max(max,Number(row.before??0),Number(row.after??0));
  }
  /** @param {string} value @param {boolean} [first] */
  function mark(value,first){
    if(value==null)return "No value";
    if(!baseline&&rows.length===1)return html`<strong>${value}</strong>`;
    const scale=100/(max-min||1);
    return html`${value}<svg viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true">
      <rect x=${(Math.min(0,Number(value))-min)*scale} y="1" height="4"
        width=${Math.abs(Number(value))*scale} fill=${first?"#63778c":"#24629e"}></rect>
      <line x1=${-min*scale} x2=${-min*scale} y1="0" y2="6" stroke="#132d4b"/>
    </svg>`;
  }
  return html`<section>
    <div class="paper-intro">
      <h2>${item.reviewTitle||[presentation?.sectionName,presentation?.panel?.title,presentation?.tab,item.title]
        .filter((name,i,all)=>name&&all.indexOf(name)===i).join(" · ")}</h2>
      <div>${data.metricKey} v${data.version} · ${calculationText(item)} · ${data.interval} · ${data.unit}</div>
      ${baseline?source(baseline,"Baseline · "):""}${source(item,baseline?"Selected · ":"")}
      ${scope?html`<div>${scope}</div>`:""}
      ${dates?.length?html`<div>Excluded dates · ${dates.join(", ")}</div>`:""}
      ${presentation?.caption?html`<p>${presentation.caption}</p>`:""}
    </div>
    ${rows.length?html`<table><thead><tr>
      <th>${item.title} · Period</th><th>Group</th>
      ${baseline?html`<th>Baseline</th><th>Selected</th><th>Change</th>`:html`<th>Value · ${data.unit}</th>`}
    </tr></thead><tbody>
      ${rows.map(r=>html`<tr>
        <td>${baseline&&r.earlier!==r.later?html`${r.earlier||"—"} → ${r.later||"—"}`:r.later||"Total"}</td>
        <td>${reportGroup(grouped,r.point)}</td>
        ${baseline?html`<td>${mark(r.before,true)}${r.beforePartial?" · Partial sum":""}${r.beforeRate?html`<div>${rateLabel(r.beforeRate)}</div>`:""}</td>`:""}
        <td>${mark(r.after)}${r.afterPartial?" · Partial sum":""}${r.afterRate?html`<div>${rateLabel(r.afterRate)}</div>`:""}</td>
        ${baseline?html`<td>${r.difference==null?r.state:differenceText(item,r.difference)}</td>`:""}
      </tr>`)}
    </tbody></table>`:html`<p>${data.emptyIntersection?"Filters do not overlap.":"No measurements in this period."}</p>`}
    ${baseline?trend(baseline,"Baseline · "):""}
    ${trend(item,baseline?"Selected · ":"")}
  </section>`;
}

/** A canceled or unsupported print dialog may never dispatch afterprint.
 * @type {(()=>void)|undefined} */
let clearPrint;

/** @param {Item} edition @param {Item|undefined} baseline @param {AbortSignal} signal */
export function printReport(edition,baseline,signal){
  if(signal.aborted)return;
  clearPrint?.();
  const sheet=document.createElement("div");
  sheet.className="edition-paper";
  const previous=new Map(baseline?.readings.map((/** @type {Item} */ r)=>[r.widget,r]));
  /** @type {ReturnType<typeof evidence>[]} */
  const comparisons=[];
  const sections=reviewReadings(edition.readings).map(item=>{
    const earlier=/** @type {Item|undefined} */(previous.get(item.widget));
    if(!earlier)return section(item,undefined);
    const entry=evidence(earlier,item);
    comparisons.push(entry);
    return section(item,earlier,entry.rows);
  });
  render(html`<div class="paper-heading">
    <b>MetricHarbor · ${baseline?"Edition comparison":"Report edition"}</b>
    <h1>${reportTitle(edition)}</h1>
    <div>${selectionText(edition)}</div>
    ${baseline?stamp(baseline,"Baseline"):""}${stamp(edition,baseline?"Selected":"Reporting period")}
    <p>Exact values · Missing observations have no value. ${baseline?
      "Periods align by calendar position. Change = selected minus baseline.":""}</p>
  </div>
  ${comparisons.length?changeSummary(comparisons):""}${sections}`,sheet);
  const cleanup=()=>{
    if(clearPrint===cleanup)clearPrint=undefined;
    sheet.remove();
    window.removeEventListener("afterprint",cleanup);
    signal.removeEventListener("abort",cleanup);
  };
  clearPrint=cleanup;
  document.body.append(sheet);
  window.addEventListener("afterprint",cleanup,{once:true});
  signal.addEventListener("abort",cleanup,{once:true});
  try{window.print();}
  catch(error){cleanup();throw error;}
}
