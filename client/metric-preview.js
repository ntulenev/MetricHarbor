import {previewQuery} from "./filter-values.js";
import {filterControl} from "./filters.js";
import {html,render,field,table,select} from "./ui.js";
import {calculationLabel,dateRange,metricDialog,dimensions} from "./metric-dialog.js";
import {goalSummary} from "./goals.js";
import {format,groupLabel} from "./series.js";
import {monthWindow} from "./report-period.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Context} ctx @param {Item} metric @param {Item} [reading] @param {Item} [widget] */
export function previewMetric(ctx,metric,reading,widget){
  const {body,signal,dialog,run,reset}=metricDialog(ctx,metric.name,"Metric preview","metric-preview");
  const zone=metric.schema?.timeZone||metric.timeZone||"UTC";
  const initial=reading||monthWindow(3,zone);
  const fields=dimensions(metric);
  /** @type {Map<string,string[]>} */
  const pending=new Map();
  const values=Object.fromEntries(Object.entries({...reading?.filters,...reading?.anyOf})
    .map(([key,value])=>["filter."+key,value]));
  /** @param {SubmitEvent} event */
  function calculate(event){
    event.preventDefault();
    const form=/** @type {HTMLFormElement} */(event.currentTarget);
    const data=Object.fromEntries(new FormData(form));
    run(async current=>{
      if(data.to<=data.from)throw Error("Choose an end date after the start date.");
      const grouping={interval:widget?.interval||"total",groupBy:data.groupBy||null};
      const path=previewQuery(metric,data,pending,grouping);
      const result=await ctx.api(path,"GET",undefined,undefined,current);
      if(current.aborted||!dialog.open)return;
      if(result.metricKey!==metric.key||result.version!==metric.version)throw Error("Reopen the metric and try again.");
      const point=result.points[0];
      const value=point?.exactValue??point?.value;
      const out=form.querySelector("output");
      if(out&&result.points.length&&(grouping.groupBy||grouping.interval!=="total")){
        const rows=/** @type {Item[]} */(result.points);
        const results=document.createElement('div');
        out.replaceChildren(results);
        render(html`${table(["Period","Group",metric.unit],rows.slice(0,100).map(p=>[
          p.date||"Total",grouping.groupBy?groupLabel(p.group):"All",format(p.exactValue??p.value,result.precision)+(p.missingSummand?" · Partial sum":"")]))}
          ${rows.length>100?"Showing the first 100 results. Narrow the period or filters.":""}`,results);
      }else if(out)out.textContent=value==null?"No observations in this selection":
        format(value,result.precision)+" "+metric.unit+(point?.missingSummand?" · Partial sum":"")+(result.goal?" · "+goalSummary(result):"");
    });
  }
  function updateRange(){
    const form=/** @type {HTMLFormElement} */(body.querySelector("form"));
    const data=Object.fromEntries(new FormData(form));
    const label=/** @type {HTMLElement} */(body.querySelector(".date-range"));
    const range=dateRange(String(data.from),String(data.to));
    label.textContent=range?range+" · "+zone:"Choose a valid date range.";
  }
  render(html`<p>${calculationLabel(metric.aggregation)} · ${metric.unit} · v${metric.version}</p>
    <p>${reading?"Starts with the widget’s dates, grouping and effective filters.":"Starts with the last three complete months."} Changes stay in this preview.</p>
    <form @input=${reset} @change=${reset} @submit=${calculate}>
      <div class="metric-pair" @change=${updateRange}>
        ${field("From","from",initial.from,"date")}
        ${field("Until (exclusive)","to",initial.to,"date")}
      </div>
      <small class="date-range"></small>
      ${fields.length?select("Group by","groupBy",[["","All observations"],...fields.map(f=>[f.key,f.name])],widget?.groupBy||""):""}
      <div class="metric-pair">
        ${fields.map(f=>filterControl("filter."+f.key,{
          prefix:"preview-",label:f.name,ids:[f.key],choices:new Set(f.allowed||[]),enumerated:!!f.allowed?.length,
          sources:[{metric:metric.key,version:metric.version,key:f.key}]
        },values,ctx.api,pending,signal))}
      </div>
      <button class="primary">Calculate</button>
      <output aria-live="polite"></output>
    </form>`,body);
  updateRange();
}
