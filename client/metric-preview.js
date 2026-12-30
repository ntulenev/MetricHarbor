import {html,render,field} from "./ui.js";
import {calculationLabel,dateRange,metricDialog,readingPath,valuePicker} from "./metric-dialog.js";
import {goalSummary} from "./goals.js";
import {format} from "./series.js";
import {monthWindow} from "./report-period.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Context} ctx @param {Item} metric */
export function previewMetric(ctx,metric){
  const {body,signal,dialog,run,reset}=metricDialog(ctx,metric.name,"Metric preview","metric-preview");
  const zone=metric.timeZone||"UTC";
  const initial=monthWindow(3,zone);
  const picker=valuePicker(ctx,signal);
  /** @param {SubmitEvent} event */
  function calculate(event){
    event.preventDefault();
    const form=/** @type {HTMLFormElement} */(event.currentTarget);
    const data=Object.fromEntries(new FormData(form));
    run(async current=>{
      if(data.to<=data.from)throw Error("Choose an end date after the start date.");
      const path=readingPath(metric,data,String(data.dimension||""),String(data.filterValue||""));
      const result=await ctx.api(path,"GET",undefined,undefined,current);
      if(current.aborted||!dialog.open)return;
      if(result.metricKey!==metric.key||result.version!==metric.version)throw Error("Reopen the metric and try again.");
      const point=result.points[0];
      const value=point?.exactValue??point?.value;
      const out=form.querySelector("output");
      if(out)out.textContent=value==null?"No observations in this selection":
        format(value,result.precision)+" "+metric.unit+(result.goal?" · "+goalSummary(result):"");
    });
  }
  function updateRange(){
    const form=/** @type {HTMLFormElement} */(body.querySelector("form"));
    const data=Object.fromEntries(new FormData(form));
    const label=/** @type {HTMLElement} */(body.querySelector(".date-range"));
    const range=dateRange(String(data.from),String(data.to));
    label.textContent=range?range+" · "+zone:"Choose a valid date range.";
    const filter=data.dimension?data.dimension+"="+(data.filterValue||""):"";
    if(range)picker.set(metric,data,filter);
  }
  render(html`<p>${calculationLabel(metric.aggregation)} · ${metric.unit} · v${metric.version}</p>
    <p>Preview uses its own dates and filters. It starts with all values for the last three complete months.</p>
    <form @input=${reset} @submit=${calculate}>
      <div class="metric-pair" @change=${updateRange}>
        ${field("From","from",initial.from,"date")}
        ${field("Until (exclusive)","to",initial.to,"date")}
      </div>
      <small class="date-range"></small>
      ${picker.root}
      <button class="primary">Calculate</button>
      <output aria-live="polite"></output>
    </form>`,body);
  updateRange();
}
