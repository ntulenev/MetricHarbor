import {Decimal} from "decimal.js";
import {html,field,select} from "./ui.js";
import {format} from "./series.js";
/** @import {Item} from "./ui.js" */

const orders=[
  ["valueDesc","Highest value"],["valueAsc","Lowest value"],
  ["changeDesc","Largest increase"],["changeAsc","Largest decrease"]
];

/** @param {Item} w */
export function rankingEditor(w){
  if(w.type!=="table"||!w.groupBy||w.interval!=="total")return "";
  return html`${select("Rank groups by","ranking",[["","Unranked"],...orders],w.ranking?.sort)}
    ${field("Rows to show (1–100)","rowLimit",w.ranking?.limit??10,"number")}
    <label class="goal-option"><input name="highlight" type="checkbox" .checked=${!!w.ranking?.highlight}>
      Highlight increases and decreases</label>
    <small>Ranking compares each group with its previous period. All groups remain available.</small>`;
}

/** Compare unrounded decimal strings. The group tie breaker is independent of locale and input order.
 * @param {Item[]} points @param {string} sort */
export function ranked(points,sort){
  const direction=sort.endsWith("Desc")?-1:1;
  return points.map(point=>{
    const value=sort.startsWith("change")?point.previous?.change:point.exactValue??point.value;
    return {point,value:value==null?null:new Decimal(value)};
  }).sort((a,b)=>{
    if(a.value==null&&b.value!=null)return 1;
    if(b.value==null&&a.value!=null)return -1;
    const diff=a.value&&b.value?a.value.cmp(b.value)*direction:0;
    const x=a.point.group,y=b.point.group;
    return diff||(x===y?0:x==null?1:y==null||x<y?-1:1);
  }).map(entry=>entry.point);
}

/** @param {Item} point @param {number} precision @param {boolean} highlight */
export function changeCell(point,precision,highlight){
  const delta=point.previous?.change;
  if(point.previous?.missingSummand)return "Previous sum incomplete";
  if(point.missingSummand)return "Current sum incomplete";
  if(delta==null)return "No comparison";
  const sign=new Decimal(delta).cmp(0);
  const label=sign>0?"+":"";
  const tone=sign>0?"rise":sign<0?"fall":"flat";
  return html`<span class=${highlight?"rank-change "+tone:""} title=${delta}>
    ${label}${format(delta,precision)}${point.previous.percentagePoints?" pp":""}</span>`;
}

/** @param {Item} options @param {Item[]} points @param {(rows:Item[])=>void} draw */
export function rankControls(options,points,draw){
  let sort=options.sort,expanded=false;
  let rows=ranked(points,sort);
  function visible(){return expanded?rows:rows.slice(0,options.limit);}
  function controls(){
    const prior=points[0]?.previous;
    return html`<div class="row rank-controls" @change=${(/** @type {Event} */ event)=>{
      sort=/** @type {HTMLSelectElement} */(event.target).value;
      rows=ranked(points,sort);
      draw(visible());
    }}>
      ${select("Sort groups","rank",orders,sort)}
      <span role="status">${Math.min(expanded?rows.length:options.limit,rows.length)} of ${rows.length} groups</span>
      ${options.limit<rows.length?html`<button @click=${()=>{
        expanded=!expanded;draw(visible());
      }}>${expanded?"Show first "+options.limit:"Show all groups"}</button>`:""}
    </div>
    ${prior?html`<small>Compared with ${prior.from} to ${prior.to} exclusive</small>`:""}`;
  }
  return {visible,controls};
}
