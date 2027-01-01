import {html,heading,select,all} from "./ui.js";
import {samplePeriod} from "./metric-draft.js";
import {starterDimensions,starterPlan} from "./starter-design.js";
import {review} from "./template-review.js";
import "./templates.css";
/** @import {Context,Item} from "./ui.js" */

/** @param {Context} ctx */
export async function starterDashboard(ctx){
  const {api,show,go,signal,run}=ctx;
  const [catalog,health]=await Promise.all([all(api,"/metrics"),
    api("/workspace/health","GET",undefined,undefined,signal)]);
  if(signal.aborted)return;
  const datasets=/** @type {Item[]} */(health.datasets);
  const sources=new Map(datasets.map(d=>[d.id,d]));
  const metrics=catalog.filter(m=>sources.has(m.schema.id)&&starterDimensions(m).length);
  const title=heading("Start from a metric",html`<button @click=${()=>go("overview")}>Dashboards</button>`);
  if(!metrics.length){
    show(html`${title}<section class="panel"><h2>Choose a dimension first</h2>
      <p>In Metrics, create or revise a metric and enable at least one dimension for filtering and grouping.
        For a metric with no dimensions, create a blank dashboard instead.</p>
      <button @click=${()=>go("metrics")}>Open metrics</button></section>`);
    return;
  }
  let index=0,pending=false;
  /** @param {Item} metric */
  function defaults(metric){
    const dataset=sources.get(metric.schema.id);
    return {name:metric.name,dimension:starterDimensions(metric)[0].id,
      ...samplePeriod(dataset?.last,metric.schema.timeZone)};
  }
  let input=defaults(metrics[0]);
  const templateId=crypto.randomUUID();
  /** @param {Event} event */
  const value=event=>/** @type {HTMLInputElement} */(event.target).value;
  async function preview(){
    if(pending||signal.aborted)return;
    const metric=metrics[index];
    const plan=starterPlan(metric,input,templateId);
    pending=true;
    draw();
    try{
      const result=await api("/dashboards/templates/preview","POST",plan,undefined,signal);
      pending=false;
      if(signal.aborted)return;
      review(ctx,plan,result,[metric],draw);
      window.scrollTo(0,0);
    }finally{
      if(pending){pending=false;draw();}
    }
  }
  function draw(){
    if(signal.aborted)return;
    const metric=metrics[index];
    show(html`${title}
      <form @submit=${(/** @type {Event} */ e)=>{e.preventDefault();run(preview);}}>
        <fieldset class="template-options starter-options" ?disabled=${pending}>
          <div class="panel template-intro">
            <h2>Source and period</h2>
            <p>Choose an active metric with an enabled dimension. Every widget uses this version.</p>
            <div class="row">
              <div @change=${(/** @type {Event} */ e)=>{
                const custom=input.name!==metrics[index].name;
                index=Number(value(e));
                const next=defaults(metrics[index]);
                if(custom)next.name=input.name;
                input=next;
                draw();
              }}>${select("Metric version","metric",metrics.map((m,i)=>
                [String(i),m.name+" · v"+m.version+" · "+m.unit+" · "+m.key]),String(index))}</div>
              <div @change=${(/** @type {Event} */ e)=>{input.dimension=value(e);}}>
                ${select("Breakdown and filter","dimension",starterDimensions(metric).map(f=>[f.id,f.name]),input.dimension)}
              </div>
            </div>
            <p>${metric.schema.name} · ${metric.aggregation} · ${metric.schema.timeZone}</p>
            <div class="row">
              <label>Dashboard name<input required maxlength="160" .value=${input.name}
                @input=${(/** @type {Event} */ e)=>{input.name=value(e);}}></label>
              <label>From<input type="date" required .value=${input.from}
                @input=${(/** @type {Event} */ e)=>{input.from=value(e);}}></label>
              <label>Until (exclusive)<input type="date" required .value=${input.to}
                @input=${(/** @type {Event} */ e)=>{input.to=value(e);}}></label>
            </div>
          </div>
          <div class="panel template-intro">
            <h2>Two editable pages</h2>
            <p><strong>Overview</strong> · Filter the KPI and daily trend while comparing all groups in the bar chart.</p>
            <p><strong>Details</strong> · Once published, open a bar to see daily readings for its group.</p>
            <p>Review both pages before creating the draft. Readers keep their current dashboards until you publish.</p>
            <button class="primary">${pending?"Loading preview…":"Preview draft"}</button>
          </div>
        </fieldset>
      </form>`);
  }
  draw();
}
