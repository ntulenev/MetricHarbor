import {html,render,date,table} from "./ui.js";
import {readingNumber,names as aggregations} from "./calculations.js";
import {goalSummary} from "./goals.js";
import {rateLabel} from "./rates.js";
import {analysisLabels} from "./time-analysis.js";
import {format} from "./series.js";
import {aligned,differenceText} from "./edition-compare.js";
import {filters} from "./edition-layout.js";
import {hasGroups,reportGroup} from "./edition-data.js";
/** @import {Item} from "./ui.js" */

/** @param {any} exact @param {Item} data */
function value(exact,data){
  if(exact==null)return html`<span class="edition-muted">No value</span>`;
  const display=format(exact,data.precision);
  return html`<span><strong>${display}</strong> ${data.unit}
    ${!readingNumber({exactValue:exact}).eq(display.replaceAll(",",""))?html`<small>Exact · ${exact}</small>`:""}</span>`;
}

/** @param {Item} item */
export function calculationText(item){
  const c=item.calculation;
  if(!c?.aggregation)return "Calculation unavailable for this earlier capture";
  const analysis=c.analysis;
  return [aggregations[c.aggregation]||c.aggregation,
    ...analysisLabels(analysis),c.comparePrevious&&!analysis?.mode?"Previous period":"",
    c.wholeMonths?"Whole months":"",c.groupBy?"Grouped by "+c.groupBy:""].filter(Boolean).join(" · ");
}

/** @param {Item} item @param {string} label */
function context(item,label){
  const {data,calculation}=item;
  const previous=data.previous;
  const excluded=calculation?.analysis?.holidays;
  return html`<div>
    ${label?html`<strong>${label} · </strong>`:""}${calculationText(item)}
    <small> · Last delivery ${date(data.lastImportedAt)} ${data.stale?"· Stale":""}</small>
    ${excluded?.length?html`<details><summary>Excluded dates</summary>${excluded.join(", ")}</details>`:""}
    ${data.goal?html`<p>${goalSummary(data)}</p>`:""}
    ${previous?html`<p>Reference · ${previous.from} to ${previous.to} (exclusive) · ${value(previous.exactValue,data)}${previous.missingSummand?" · Partial sum":""}
      ${previous.change==null?"":" · Change "+previous.change+" "+(previous.percentagePoints?"percentage points":data.unit)}
      ${previous.relativePercent==null?"":" ("+previous.relativePercent+"%)"}</p>`:""}
    ${data.sparkline?html`<details><summary>Daily trend · ${data.sparkline.length} readings</summary>
      ${table(["Date","Value"],data.sparkline.map((/** @type {Item} */ p)=>[p.date,html`${value(p.exactValue,data)}${p.missingSummand?" · Partial sum":""}`]))}</details>`:""}
  </div>`;
}

/** @param {Item} item @param {Map<string,number>} offsets @param {Item} [other]
 * @param {boolean} [original] @param {boolean} [editions]
 * @param {ReturnType<typeof aligned>} [rows]
 * @param {Map<string,(index:number)=>void>} [targets] */
export function reading(item,offsets,other,original=false,editions=false,rows,targets){
  const {title,data,widget}=item;
  const limit=100;
  const target=document.createElement("section");
  target.className="edition-reading";
  target.dataset.widget=widget;
  const grouped=hasGroups(item)??(other?hasGroups(other):null);
  const reverse=original||editions;
  const left=other&&reverse?other:item,right=other&&!reverse?other:item;
  const delta=other?rows??aligned(left.data,right.data,left.calculation?.analysis,right.calculation?.analysis):null;
  let min=0,max=0;
  for(const row of delta||[]){
    min=Math.min(min,Number(row.before??0),Number(row.after??0));
    max=Math.max(max,Number(row.before??0),Number(row.after??0));
  }
  /** @param {any} exact @param {boolean} second @param {Item} [rate] @param {boolean} [partial] */
  function bar(exact,second,rate,partial){
    const range=max-min||1;
    const start=(Math.min(0,Number(exact))-min)*100/range;
    const width=Math.abs(Number(exact))*100/range;
    return html`<div class="edition-measure">${value(exact,data)}${partial?" · Partial sum":""}
      ${rate?html`<small>${rateLabel(rate)}</small>`:""}
      ${exact==null?"":html`<div aria-hidden="true" class=${second?"after":"before"}
        style=${"--begin:"+start+"%;--length:"+width+"%;--zero:"+(-min*100/range)+"%"}></div>`}</div>`;
  }
  const unpaired=delta?.filter(r=>r.state==="Unpaired").length??0;
  const changed=delta?.filter(r=>r.state!=="Unchanged"&&r.state!=="Unpaired");
  const count=delta?.length??data.points.length;
  const effective=filters(data);
  const names=editions?["Baseline","Selected"]:original?["Original","Correction"]:["Captured","Live now"];
  let differencesOnly=false;
  /** @param {number} start */
  function show(start){
    const comparisons=differencesOnly?changed:delta;
    const length=comparisons?.length??count;
    const offset=Math.min(start,Math.max(0,Math.floor((length-1)/limit)*limit));
    if(!differencesOnly)offsets.set(widget,offset);
    const rows=comparisons?
      comparisons.slice(offset,offset+limit).map(r=>[
        !r.earlier&&!r.later?"Total":r.earlier===r.later?r.earlier:html`${r.earlier||"—"} → ${r.later||"—"}`,
        reportGroup(grouped,r.point||{}),bar(r.before,false,r.beforeRate,r.beforePartial),bar(r.after,true,r.afterRate,r.afterPartial),
        r.state==="Unchanged"?r.state:html`<span class="edition-delta"><strong>${r.state}</strong>
          ${r.difference==null?"":html`<small>${differenceText(item,r.difference)}</small>`}</span>`]):
      data.points.slice(offset,offset+limit).map((/** @type {Item} */ p)=>
        [p.date||"Total",reportGroup(grouped,p),p.rate?html`<div>${value(p.exactValue,data)}
          <small>${rateLabel(p.rate)}</small></div>`:p.missingSummand?html`${value(p.exactValue,data)} · Partial sum`:value(p.exactValue,data)]);
    render(html`<h3>${item.reviewTitle||title} <small>${data.metricKey} v${data.version}</small></h3>
      <p>${editions?html`Baseline · ${left.data.from} to ${left.data.to} (exclusive)<br>Selected · `:""}${data.from} to ${data.to} (exclusive) · ${data.timeZone} · ${data.interval}
        ${effective?html`<br>${effective}`:""}</p>
      ${other?html`${context(left,names[0])}${context(right,names[1])}`:context(item,"")}
      ${changed?html`<div class="row edition-summary">
        <strong>${changed.length} of ${count-unpaired} ${count-unpaired===1?"row":"rows"} ${changed.length===1?"differs":"differ"}</strong>
        ${unpaired?html`<span>${unpaired} unpaired · no matching period</span>`:""}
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
  targets?.set(widget,index=>{
    differencesOnly=false;
    show(Math.floor(index/limit)*limit);
    const row=/** @type {HTMLElement|undefined} */(target.querySelectorAll(":scope > .overflow tbody tr")[index%limit]);
    if(!row)return;
    row.tabIndex=-1;
    row.focus({preventScroll:true});
    row.scrollIntoView({block:"center",inline:"nearest"});
  });
  show(offsets.get(widget)||0);
  return target;
}
