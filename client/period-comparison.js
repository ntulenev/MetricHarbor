import {format} from "./series.js";
import {html} from "./ui.js";
/** @import {Item} from "./ui.js" */

/** @param {`${number}`} value @param {number} precision */
function signed(value,precision){
  const text=format(value,precision);
  return value.startsWith("-")||Number(value)===0?text:"+"+text;
}

/** @param {Item} data */
export function comparison(data){
  const prior=data.previous;
  if(!prior)return "";
  if(prior.missingSummand||data.points[0]?.missingSummand)return html`<div class="period-change">
    <strong>${prior.missingSummand?"Previous period has a partial sum":"Current period has a partial sum"}</strong>
    <span>Change unavailable</span></div>`;
  const delta=prior.change;
  const unit=prior.percentagePoints?"pp":data.unit;
  const change=delta==null?prior.exactValue==null?"No previous reading":"No current reading":
    signed(delta,data.precision)+" "+unit;
  return html`<div class="period-change">
    <strong>${change}</strong>
    ${prior.relativePercent==null?"":signed(prior.relativePercent,1)+"%"}
    <span>vs ${prior.exactValue==null?"previous period":format(prior.exactValue,data.precision)+" "+data.unit}</span>
  </div>`;
}

/** @param {Item} data */
export function comparisonDetails(data){
  const prior=data.previous;
  if(!prior)return "";
  const actual=data.points[0]?.exactValue;
  return html`<h3>Previous period</h3>
    <p>Local dates in ${data.timeZone}. End dates are exclusive.</p>
    <dl class="comparison-details">
      <dt>Current · ${data.from} to ${data.to}</dt>
      <dd>${actual==null?"No reading":actual+" "+data.unit}</dd>
      <dt>Previous · ${prior.from} to ${prior.to}</dt>
      <dd>${prior.exactValue==null?"No reading":prior.exactValue+" "+data.unit}${prior.missingSummand?" · Partial sum":""}</dd>
      <dt>Change</dt>
      <dd>${prior.missingSummand||data.points[0]?.missingSummand?"Both periods need complete inputs":prior.change==null?"Both periods need a reading":
        prior.change+(prior.percentagePoints?" percentage points":" "+data.unit)}</dd>
      ${prior.change!=null&&!prior.percentagePoints?html`
        <dt>Relative change</dt><dd>${prior.relativePercent!=null?prior.relativePercent+"%":
          Number(prior.exactValue)===0?"Unavailable because the previous reading is zero":"Outside the numeric range"}</dd>`:""}
    </dl>`;
}
