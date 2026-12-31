import {readingQuality,freshness} from "./reading-quality.js";
import {analysisLabels} from "./time-analysis.js";
import {groupLabel,groupState} from "./series.js";
import {calculationHelp} from "./calculations.js";
import {previewMetric} from "./metric-preview.js";
import {comparisonDetails} from "./period-comparison.js";
import {goalSummary,pointGoal} from "./goals.js";
import {html,render,date} from "./ui.js";
import {metricDialog,calculationLabel,dateRange,dimensions} from "./metric-dialog.js";
import {compareMetric} from "./metric-comparison.js";
export {compare} from "./metric-comparison.js";
import {download} from "./csv.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Context} ctx */
export function personal(ctx){
  const prefix="views/"+ctx.me.id+"/"+ctx.project.id+"/";
  const enabled=ctx.me.id&&!ctx.me.demo&&!ctx.me.publicView&&!ctx.me.preview;
  /** @param {string} key @returns {Item|undefined} */
  function get(key){
    try { if(enabled)return JSON.parse(localStorage.getItem(prefix+key)||"null"); } catch {}
  }
  /** @param {string} key @param {Item|null} data */
  function put(key,data){
    if(!enabled)return;
    try{
      if(data)localStorage.setItem(prefix+key,JSON.stringify(data));
      else localStorage.removeItem(prefix+key);
    }catch{ctx.error(Error("Browser storage unavailable."));}
  }
  /** @type {Set<string>|undefined} */
  let favorites;
  async function sync(){
    try{
      favorites=new Set(await ctx.api("/views/favorites","GET",undefined,undefined,ctx.signal));
    }catch{if(!ctx.signal.aborted)ctx.error(Error("Account favorites unavailable. Showing browser favorites."));}
  }
  /** @param {string} id */
  const favorite=id=>!!favorites?.has(id)||!!get("favorite/"+id);
  /** @param {Item} board @param {()=>void} redraw */
  function star(board,redraw){
    if(!enabled)return "";
    const key="favorite/"+board.id, saved=favorite(board.id);
    return html`<button class="favorite-toggle" title=${saved?"Remove from Favorites":"Add to Favorites"}
      aria-label=${"Favorite "+board.design.name} aria-pressed=${saved}
      @click=${()=>ctx.run(async()=>{
          if(favorites&&board.publishedAt){
            favorites=new Set(await ctx.api("/views/favorites?dashboard="+board.id+"&selected="+!saved,"POST"));
            put(key,null);
          }else put(key,saved?null:{saved:true});
          redraw();
        })}>
      <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill=${saved?"currentColor":"none"}
        stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">
        <path d="m12 2 3.1 6.4 7 1-5.1 5 1.2 7.1L12 18l-6.2 3.5L7 14.4l-5.1-5 7-1Z"/>
      </svg>${saved?"Favorited":"Favorite"}</button>`;
  }
  /** @param {string} page @param {Item} period @param {(p:Item)=>void} apply */
  function view(page,period,apply){
    if(!enabled||!page)return "";
    const key=ctx.id+"/"+page;
    const saved=get(key);
    return html`<div class="row saved-view">
      <button title="Keep this period and filters in this browser" @click=${()=>{
        put(key,period);apply(period);
      }}>${saved?"Update saved view":"Save view"}</button>
      ${saved?html`<button @click=${()=>apply(saved)}>Load saved view</button>
        <button @click=${()=>{put(key,null);apply(period);}}>Forget view</button>`:""}
      <small>Private to this browser profile</small></div>`;
  }
  return {enabled,star,favorite,view,get,put,sync};
}

/** @param {Item} metric @param {Item} data */
export function appliedFilters(metric,data){
  if(data.emptyIntersection)return "No matching values";
  const labels=dimensions(metric);
  return Object.entries({...data.filters,...data.anyOf}).map(([key,value])=>{
    const name=labels.find(f=>f.key===key)?.name||key;
    return name+" · "+(Array.isArray(value)?value.join(" or "):value);
  }).join(", ")||"All values";
}

/** @param {MouseEvent} event */
function actions(event){
  const button=/** @type {HTMLButtonElement} */(event.currentTarget);
  const menu=/** @type {HTMLElement} */(button.nextElementSibling);
  if(menu.matches(":popover-open")){menu.hidePopover();return;}
  menu.showPopover();
  const rect=button.getBoundingClientRect();
  const gap=6;
  menu.style.left=Math.max(gap,Math.min(innerWidth-gap,rect.right)-menu.offsetWidth)+"px";
  menu.style.top=Math.max(gap,rect.bottom+gap+menu.offsetHeight<=innerHeight?
    rect.bottom+gap:rect.top-menu.offsetHeight-gap)+"px";
  button.setAttribute("aria-expanded","true");
  menu.querySelector("button")?.focus({preventScroll:true});
  const scope=new AbortController();
  const hide=()=>menu.hidePopover();
  window.addEventListener("scroll",hide,{capture:true,signal:scope.signal});
  window.addEventListener("resize",hide,{signal:scope.signal});
  menu.addEventListener("beforetoggle",()=>{
    scope.abort();
    button.setAttribute("aria-expanded","false");
    if(menu.contains(document.activeElement))button.focus({preventScroll:true});
  },{once:true});
}

/** @param {MouseEvent} event */
function dismiss(event){
  const button=/** @type {HTMLButtonElement} */(event.currentTarget);
  button.parentElement?.hidePopover();
}

/** @param {Item} data */
export function constraints(data){
  /** @param {Item} values */
  const label=values=>Object.entries(values||{}).map(([k,v])=>k+" = "+JSON.stringify(v)).join(", ")||"All";
  return "Page · "+label({...data.pageFilters,...data.pageAnyOf})+" | Widget · "+label(data.localFilters)+
    " | Result · "+(data.emptyIntersection?"No intersection":label({...data.filters,...data.anyOf}));
}

/** @param {Context} ctx @param {Item} w @param {Item} m @param {Item} data @param {number} revision @param {Item[]} metrics */
export function explain(ctx,w,m,data,revision,metrics){
  const filters=constraints(data);
  const store=personal(ctx);
  const canCompare=m.aggregation==="sum"&&store.enabled&&!w.analysis;
  const points=/** @type {Item[]} */ (data.points);
  const measure=m.name||w.title;
  const zone=m.schema?.timeZone||"UTC";
  const source=m.schema?.name;
  /** @param {Item} previous */
  function previousColumns(previous){
    return previous?[previous.from,previous.to,previous.exactValue,previous.change,
      previous.percentagePoints?"pp":data.unit,previous.relativePercent]:[];
  }
  function csv(){
    download("metric-values.csv",[
      ["Project","Dashboard","Revision","Widget","Metric","Version","From","Until","Time zone","Filters","Page filters","Local filters","Effective filters","Conflict",
        ...(w.analysis?["Time analysis"]:[]),"Period","Group","Missing group","Group state","Unit","Exact value","Last delivery","Last change",...(data.goal?["Direction","Target","Target status","Actual − target"]:[]),
        ...(data.previous||points[0]?.previous?["Previous from","Previous until","Previous value","Change","Change unit","Relative percent"]:[]),
        ...(points[0]?.rate?["Numerator","Denominator","Excluded pairs"]:[])],
      ...points.map(p=>[ctx.project.name,ctx.id,revision,w.title,measure,w.metricVersion,data.from,data.to,zone,filters,
        JSON.stringify({...data.pageFilters,...data.pageAnyOf}),JSON.stringify(data.localFilters||{}),
        JSON.stringify({...data.filters,...data.anyOf}),data.emptyIntersection,
        ...(w.analysis?[JSON.stringify(w.analysis)]:[]),p.date||"Total",p.group,w.groupBy&&p.group==null?"Yes":"No",
        groupState(w.groupBy,p.group),data.unit,p.exactValue??p.value,
        data.lastImportedAt,data.lastChangedAt,...(data.goal?[data.goal.direction,data.goal.target,...pointGoal(data.goal,p.exactValue,data.unit).slice(1)]:[]),
        ...previousColumns(p.previous??data.previous),
        ...(p.rate?[p.rate.numerator,p.rate.denominator,p.rate.excluded]:[])])
    ]);
  }
  function information(){
    const {body}=metricDialog(ctx,w.title,"Metric information","explain");
    const page={...data.pageFilters,...data.pageAnyOf};
    render(html`
      ${m.description?html`<p>${m.description}</p>`:""}
      <ol class="reading-flow" aria-label="Metric dependencies">
        <li>${source||"Reported observations"}</li>
        <li>${calculationLabel(m.aggregation||w.interval)} · ${measure} v${w.metricVersion}</li>
        <li>${w.title}</li>
      </ol>
      <dl class="metric-facts">
        <dt>Metric</dt><dd>${measure} · v${w.metricVersion}</dd>
        <dt>Calculation</dt><dd>${calculationLabel(m.aggregation||w.interval)} · ${data.unit}</dd>
        ${m.valueField?html`<dt>Value field</dt><dd>${m.valueField}</dd>`:""}
        ${m.weightField?html`<dt>Weight field</dt><dd>${m.weightField}</dd>`:""}
        ${m.condition?html`<dt>Condition</dt><dd>${m.condition.field} = ${m.condition.equalsValue}</dd>`:""}
        ${w.analysis?html`<dt>Time analysis</dt><dd>${analysisLabels(w.analysis).join(" · ")}
          ${w.analysis.sparkline?" Daily trend":""}
          ${w.analysis.holidays?.length?html`<details><summary>Excluded dates</summary>
            ${w.analysis.holidays.join(", ")}</details>`:""}</dd>`:""}
        <dt>Freshness</dt><dd>${freshness(m,data)}</dd>
        <dt>Period</dt><dd>${dateRange(data.from,data.to)} · ${zone}</dd>
        <dt>Filters</dt><dd>${appliedFilters(m,data)}</dd>
        ${Object.keys(page).length&&Object.keys(data.localFilters||{}).length?html`
          <dt>Page filter</dt><dd>${appliedFilters(m,{filters:page})}</dd>
          <dt>Widget filter</dt><dd>${appliedFilters(m,{filters:data.localFilters})}</dd>`:""}
        ${source?html`<dt>Source</dt><dd>${["admin","editor"].includes(ctx.project.role)?
          html`<a href=${"#"+ctx.project.id+"/datasets/"+m.schema.id}>${source}</a>
          · <a href=${"#"+ctx.project.id+"/health"}>Delivery health</a>`:source}</dd>`:""}
        <dt>Last delivery</dt><dd>${data.stale?"Stale · ":""}${date(data.lastImportedAt)}</dd>
        ${data.lastChangedAt&&data.lastChangedAt!==data.lastImportedAt?html`
          <dt>Last edit</dt><dd>${date(data.lastChangedAt)}</dd>`:""}
        ${data.goal?html`<dt>Target</dt><dd>${goalSummary(data)}${w.type==="kpi"&&data.goalMet!=null?
          " · Exact reading "+points[0].exactValue+" "+data.unit:""}</dd>`:""}
      </dl>
      ${m.aggregation==="ratioOfSums"?html`<p>Percentage of matched sums.
        ${m.denominatorField?m.valueField+" / "+m.denominatorField+" × 100":""}
        Incomplete pairs are excluded. A zero denominator has no rate.</p>`:""}
      ${m.aggregation!=="ratioOfSums"&&calculationHelp(m.aggregation)?html`<p>${calculationHelp(m.aggregation)}</p>`:""}
      ${qualityDetails(data,w)}
      ${comparisonDetails(data)}
      ${!ctx.me.publicView&&m.key&&!data.emptyIntersection?html`<button type="button"
        @click=${()=>previewMetric(ctx,m,data,w)}>${w.analysis?"Preview base metric without time analysis":"Preview with these filters"}</button>`:""}`,body);
  }
  return html`<span class="metric-tools">
    <button class="metric-info" type="button" aria-haspopup="dialog"
      aria-label=${"About "+w.title} title="Metric information" @click=${information}>
      <svg class="info-symbol" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"
        fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round">
        <circle cx="12" cy="12" r="9.5"/>
        <path d="M12 11.5v5"/>
        <circle cx="12" cy="7.75" r="1.2" stroke="none" fill="currentColor"/>
      </svg><span>Info</span>
    </button>
    ${points.length?html`
      <button class="metric-more" type="button" aria-expanded="false" aria-label=${"Actions for "+w.title}
        title=${canCompare?"Compare or download CSV":"Download CSV"} @click=${actions}>
        <svg class="info-symbol" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor">
          <circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/>
        </svg><span>Actions</span>
      </button>
      <span class="metric-actions" popover="auto" role="group" aria-label="Metric actions">
        ${canCompare?html`<button type="button" aria-haspopup="dialog" @click=${(/** @type {MouseEvent} */ event)=>{
          dismiss(event);
          compareMetric(ctx,w,m,data,metrics,appliedFilters(m,data),store);
        }}>Compare</button>`:""}
        <button type="button" @click=${(/** @type {MouseEvent} */ event)=>{dismiss(event);csv();}}>Download CSV</button>
      </span>`:""}
  </span>`;
}

/** @param {Item} data @param {Item} widget */
function qualityDetails(data,widget){
  const quality=readingQuality(data,widget);
  if(!quality)return "";
  const {percent,observed,expected,missing,unusual,eligible,daily}=quality;
  const limit=20;
  return html`<section class="reading-quality">
    <h3>${daily?"Daily trend coverage":"Period coverage"}</h3>
    ${percent==null?html`<p>No scheduled periods in this range.</p>`:html`
      <strong>${percent.toLocaleString("en",{maximumFractionDigits:2})}% · ${observed} of ${expected}</strong>
      <progress max="100" value=${percent} aria-label="Periods with a numeric reading"></progress>
      <p>At least one numeric value across all groups per scheduled ${daily?"day":data.interval}.
        A reported zero counts. Missing readings stay empty.</p>`}
    ${missing.length?html`<details><summary>Missing periods · ${missing.length}</summary>
      <p>${missing.slice(0,limit).join(", ")}${missing.length>limit?" … narrow the range for more":""}</p></details>`:""}
    ${eligible?html`<details><summary>Unusual readings · ${unusual.length}</summary>
      <p>Values outside the quartiles by more than 1.5 times the interquartile range.
        Each group needs eight readings. Review these values before drawing conclusions.</p>
      ${unusual.slice(0,limit).map(p=>html`<p>${p.date} ${widget.groupBy?groupLabel(p.group):""}
        · ${p.exactValue??p.value} ${data.unit}</p>`)}
      ${unusual.length>limit?"Showing the first 20. Narrow the date range for more.":""}
    </details>`:html`<p>Outlier checks require eight numeric readings in a group and exclude running totals.</p>`}
  </section>`;
}
