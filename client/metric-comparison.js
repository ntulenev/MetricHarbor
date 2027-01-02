import {Decimal} from "decimal.js";
import {html,field,render,select,all} from "./ui.js";
import {metricDialog,readingPath,dateRange,valuePicker} from "./metric-dialog.js";
/** @import {Context,Item} from "./ui.js" */

const Exact=Decimal.clone({precision:60});

/** @param {Item[]} points */
function sum(points){
  if(points.some(p=>p.missingSummand))return null;
  const values=points.map(p=>p.exactValue??p.value).filter(v=>v!=null);
  return values.length ? values.reduce((n,x)=>n.plus(x),new Exact(0)) : null;
}

/** @param {Item[]} points @param {number|string|Item[]} denominator @param {string} [threshold] */
export function compare(points,denominator,threshold){
  const value=sum(points);
  const base=Array.isArray(denominator)?sum(denominator):new Exact(denominator);
  const quotient=value&&base&&!base.isZero()?value.div(base):null;
  return {total:value?.toFixed()??null,ratio:quotient?.toDecimalPlaces(12).toFixed()??null,
    percent:quotient?.times(100).toFixed(2)??null,
    delta:value&&base?value.minus(base).toFixed():null,
    met:value&&base&&threshold?value.gte(threshold):null};
}

/** @param {Item} metric */
const identifier=metric=>metric.id+"/"+metric.version;

/** @param {Item} metric @param {Item[]} options */
export function references(metric,options){
  const found=new Map();
  for(const item of [metric,...options]){
    if(item.aggregation==="sum"&&item.unit===metric.unit&&
       (item.schema?.timeZone||"UTC")===(metric.schema?.timeZone||"UTC"))
      found.set(identifier(item),item);
  }
  return [...found.values()];
}

/** @param {Context} ctx @param {Item} widget @param {Item} metric @param {Item} data
 * @param {Item[]} metrics @param {string} filters
 * @param {ReturnType<typeof import("./views.js").personal>} store */
export function compareMetric(ctx,widget,metric,data,metrics,filters,store){
  const key="note/"+ctx.id+"/"+widget.id+"/"+widget.metricVersion;
  const note=store.get(key);
  const {body,dialog,signal,reset,run}=metricDialog(ctx,widget.title,
    "Compare totals · "+dateRange(data.from,data.to),"metric-comparison");
  const picker=valuePicker(ctx,signal);
  const options=references(metric,metrics);
  let useMetric=!!note?.reference;
  let loaded=false;
  if(data.points.some((/** @type {Item} */ p)=>p.missingSummand)){
    render(html`<p role="status" class="partial-reading">Partial sum · The widget has missing numeric inputs.
      Compare totals after the missing values are supplied.</p>`,body);
    return;
  }
  const total=sum(data.points);
  if(!total){
    render(html`<p>No observed values to compare in this period.</p>`,body);
    return;
  }
  /** @param {SubmitEvent} event */
  function calculate(event){
    event.preventDefault();
    const form=/** @type {HTMLFormElement} */(event.currentTarget);
    const values=Object.fromEntries(new FormData(form));
    const out=/** @type {HTMLOutputElement} */(form.querySelector("output"));
    run(async current=>{
      const selected=options.find(m=>identifier(m)===values.reference);
      const dimension=String(values.dimension||"");
      const value=String(values.filterValue||"");
      const baseline=String(values.baseline||"");
      let base=baseline;
      let caption="Your number";
      if(useMetric){
        if(!selected)throw Error("Choose a reference metric.");
        const path=readingPath(selected,data,dimension,value);
        const result=await ctx.api(path,"GET",undefined,undefined,current);
        if(current.aborted||!dialog.open)return;
        if(result.unit!==data.unit||result.metricKey!==selected.key||result.version!==selected.version)
          throw Error("The reference changed. Reopen the comparison.");
        if(result.points.some((/** @type {Item} */ p)=>p.missingSummand))
          throw Error("The reference is a partial sum. Choose a complete reference or check its inputs.");
        const number=sum(result.points);
        if(!number)throw Error("No reference values in this period. Try a different filter.");
        base=number.toFixed();
        caption=selected.name+" · "+(value||"All values");
      }
      const {delta,percent,met}=compare(data.points,base,String(values.threshold||""));
      if(current.aborted||!dialog.open)return;
      out.textContent="";
      const result=document.createElement("div");
      render(html`<strong>Difference ${delta} ${data.unit}</strong>
        <span>Reference · ${base} ${data.unit} (${caption})</span>
        <span>${percent==null?"Percentage unavailable for a zero reference":percent+"% of the reference"}</span>
        ${met==null?"":html`<span>${met?"Minimum reached":"Below minimum"}</span>`}`,result);
      out.append(result);
      if(values.remember){
        store.put(key,{reference:useMetric?values.reference:"",dimension:dimension?dimension+"="+value:"",
          baseline,threshold:values.threshold,note:values.note});
      }else store.put(key,null);
    });
  }
  /** @param {boolean} enabled */
  function mode(enabled){
    if(enabled===useMetric)return;
    useMetric=enabled;
    reset();
    draw();
  }
  function draw(){
    const saved=note?.reference||identifier(metric);
    render(html`<div class="reading-total">
        <small>Widget total (${data.unit}) · ${filters}</small>
        <strong>${total.toFixed()}</strong>
      </div>
      <form @input=${reset} @submit=${calculate}>
        <div class="compare-mode" role="group" aria-label="Compare with">
          <button type="button" aria-pressed=${!useMetric} @click=${()=>mode(false)}>A number</button>
          <button type="button" aria-pressed=${useMetric} @click=${()=>mode(true)}>A metric</button>
        </div>
        ${useMetric?html`<p>Same dates and unit. The reference has its own filter.</p>
          <div @change=${()=>choose("")}>
          ${select("Reference metric","reference",options.map(m=>[identifier(m),m.name+" · v"+m.version]),saved)}
          </div>${picker.root}<small class="catalog-status" role="status"></small>`:
          field("Reference number ("+data.unit+")","baseline",note?.baseline??"","number")}
        <details><summary>Optional minimum and private note</summary>
          <div>${field("Minimum widget total","threshold",note?.threshold??"","number",false)}
            ${field("Private note","note",note?.note||"","text",false)}
            <small>Enable Remember to keep the note. This minimum affects only your comparison.</small></div>
        </details>
        <label class="remember-comparison">
          <input type="checkbox" name="remember" .checked=${!!note}>Remember this comparison in this browser
        </label>
        <button class="primary">Compare</button>
        <output aria-live="polite"></output>
      </form>`,body);
    if(!useMetric)return;
    const input=/** @type {HTMLSelectElement} */(body.querySelector("select[name=reference]"));
    const status=/** @type {HTMLElement} */(body.querySelector(".catalog-status"));
    /** @param {string} previous */
    function choose(previous){
      const choice=options.find(m=>identifier(m)===input.value);
      if(choice)picker.set(choice,data,previous);
    }
    input.value=saved;
    choose(note?.dimension||"");
    if(loaded)return;
    ctx.run(async()=>{
      try{
        const catalog=await all((path)=>ctx.api(path,"GET",undefined,undefined,signal),"/metrics");
        if(signal.aborted||!input.isConnected)return;
        for(const entry of references(metric,catalog)){
          const id=identifier(entry);
          if(options.some(m=>identifier(m)===id))continue;
          options.push(entry);
          input.add(new Option(entry.name+" · v"+entry.version,id));
        }
        loaded=true;
        if(input.selectedIndex===-1){
          input.value=saved;
          if(input.selectedIndex===-1)status.textContent="The saved reference is unavailable. Choose a metric.";
          else choose(note?.dimension||"");
        }
      }catch{
        if(!signal.aborted)status.textContent="Only dashboard metrics are available right now.";
      }
    });
  }
  draw();
}
