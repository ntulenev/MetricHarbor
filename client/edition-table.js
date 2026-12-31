import {html,render,date,table} from "./ui.js";
import {format} from "./series.js";
import {changes,hasGroups,reportGroup} from "./edition-data.js";
/** @import {Item} from "./ui.js" */

/** @param {Item} data */
function filters(data){
  return Object.entries({...data.filters,...data.anyOf})
    .map(([key,value])=>key+" = "+(Array.isArray(value)?value.join(" or "):value)).join(" · ");
}

/** @param {any} exact @param {Item} data */
function value(exact,data){
  if(exact==null)return html`<span class="edition-muted">No value</span>`;
  const display=format(exact,data.precision);
  return html`<span><strong>${display}</strong> ${data.unit}
    ${display.replaceAll(",","")!==exact?html`<small>Exact · ${exact}</small>`:""}</span>`;
}

/** @param {Item} item @param {Map<string,number>} offsets @param {Item} [other]
 * @param {boolean} [original] */
export function reading(item,offsets,other,original=false){
  const {title,data,widget}=item;
  const limit=100;
  const target=document.createElement("section");
  target.className="edition-reading";
  target.dataset.widget=widget;
  const grouped=hasGroups(item)??(other?hasGroups(other):null);
  const delta=other?changes(original?other.data.points:data.points,original?data.points:other.data.points):null;
  const changed=delta?.filter(r=>r.state!=="Unchanged");
  const count=delta?.length??data.points.length;
  const effective=filters(data);
  const names=original?["Original","Correction"]:["Captured","Live now"];
  let differencesOnly=false;
  /** @param {number} start */
  function show(start){
    const comparisons=differencesOnly?changed:delta;
    const length=comparisons?.length??count;
    const offset=Math.min(start,Math.max(0,Math.floor((length-1)/limit)*limit));
    if(!differencesOnly)offsets.set(widget,offset);
    const rows=comparisons?
      comparisons.slice(offset,offset+limit).map(r=>[r.point?.date||"Total",reportGroup(grouped,r.point||{}),
        value(r.before,data),value(r.after,data),r.state==="Unchanged"?r.state:html`<strong>${r.state}</strong>`]):
      data.points.slice(offset,offset+limit).map((/** @type {Item} */ p)=>
        [p.date||"Total",reportGroup(grouped,p),value(p.exactValue,data)]);
    render(html`<h3>${title} <small>${data.metricKey} v${data.version}</small></h3>
      <p>${data.from} to ${data.to} (exclusive) · ${data.timeZone} · ${data.interval}
        ${effective?html`<br>${effective}`:""}</p>
      <small>Last delivery ${date(data.lastImportedAt)} ${data.stale?"· Stale":""}</small>
      ${changed?html`<div class="row edition-summary">
        <strong>${changed.length} of ${count} rows differ</strong>
        ${changed.length&&changed.length<count?html`<button aria-pressed=${differencesOnly}
          @click=${()=>{differencesOnly=!differencesOnly;show(differencesOnly?0:offsets.get(widget)||0);}}>
          Changes only</button>`:""}</div>`:""}
      ${rows.length?table(["Period","Group",...(comparisons?[...names,"Change"]:["Value"])],rows):
        html`<p>${data.emptyIntersection?"Filters do not overlap.":"No measurements in this period."}</p>`}
      ${length>limit?html`<div class="row">
        <button ?disabled=${!offset} @click=${()=>show(offset-limit)}>Previous</button>
        <span aria-live="polite">${offset+1}–${Math.min(length,offset+limit)} of ${length}</span>
        <button ?disabled=${offset+limit>=length} @click=${()=>show(offset+limit)}>Next</button>
      </div>`:""}`,target);
  }
  show(offsets.get(widget)||0);
  return target;
}
