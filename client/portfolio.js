import {html,all,heading,date} from "./ui.js";
import {projectPath,projectLabels,routeNames} from "./routes.js";
import {fragment} from "./explore.js";
import {rateWarning} from "./rates.js";
import {repeat} from "lit-html/directives/repeat.js";
import {bar,dailyRows,formula,mismatch,periodError,sourceGuidance,validDate} from "./portfolio-reading.js";
import "./portfolio.css";
/** @import {Context,Item} from "./ui.js" */

/** @param {Item} result */
function summary(result){
  if(result.rows.length<2)return "";
  const {reason,reading}=result.combined;
  const reasons=/** @type {Record<string,string>} */({
    unit:"Units differ.",aggregation:"Calculations differ.",grain:"Time grains differ.",
    calendar:"Reporting calendars differ.",version:"Published metric versions differ.",
    definition:"Metric definitions differ.",fields:"Fields or conditions differ.",
    filters:"Filters or date windows differ.",unconfirmed:"Confirm the populations are disjoint to combine them.",
    quality:"A required delivery check is incomplete. Review the flagged projects before combining.",
    missing_inputs:"Some observations have no numeric value. Review the partial sums below.",
    coverage:"At least one day has missing data.",freshness:"A delivery is missing or overdue.",
    non_additive:"This calculation cannot be summed.",incomplete_pairs:"Some ratio inputs are missing.",
    zero_denominator:"The combined denominator is zero.",range:"The combined result is out of range."
  });
  if(!reading)return html`<p>Separate readings · ${reasons[reason]||"No safe combined result."}</p>`;
  return html`<section class="panel work-form"><strong>Combined reading</strong>
    <span class="portfolio-value">${reading.exactValue} ${result.rows[0].definition.unit}</span>
    ${reading.rate?html`<p>${reading.rate.numerator} ÷ ${reading.rate.denominator} × 100</p>`:
      html`<p>Sum across ${result.rows.length} projects</p>`}</section>`;
}

/** @param {Context} ctx */
export async function portfolio(ctx){
  const {signal,api,show}=ctx;
  let generation=0,waiting=false;
  /** @type {Item[]} */
  let projects=[];
  /** @type {Map<string,Item>} */
  const selected=new Map();
  /** @type {Item|undefined} */
  let response;
  let disjoint=false;
  let until=new Date().toISOString().slice(0,10);
  let from=new Date(Date.parse(until)-90*86400000).toISOString().slice(0,10);
  const title=heading("Project portfolio",html`<a class="button" href="/">Projects</a>`);
  function reset(){
    generation++;
    projects=[];
    selected.clear();
    response=undefined;
    waiting=false;
    disjoint=false;
  }
  /** @param {string} id */
  async function optionsFor(id){
    const metrics=await all(api,"/projects/"+id+"/metric-discovery");
    return metrics.filter(m=>m.aggregation!=="percentOfTotal").flatMap(m=>{
      const publications=/** @type {Item[]} */(m.publications);
      const names=routeNames(publications.map(b=>({id:b.dashboard,name:b.name})));
      return publications.map(b=>{
        const suffix=names.get(b.dashboard)?.split("~")[1];
        return {m,b:suffix?{...b,name:b.name+" · Board "+suffix}:b};
      });
    });
  }
  /** @type {Map<string,Item>} */
  const resume=new Map();
  function remember(){
    resume.clear();
    for(const [id,x] of selected)if(x.choice!==""){
      const {m,b}=x.options[Number(x.choice)];
      resume.set(id,{key:m.key,version:m.version,dashboard:b.dashboard});
    }
  }
  async function load(){
    reset();
    const ticket=generation;
    show(html`${title}<p role="status">Checking membership…</p>`);
    try{
      const list=await all(api,"/portfolio");
      if(signal.aborted||ticket!==generation)return;
      projects=projectLabels(list.filter(p=>!p.archived));
      // Keep the comparison baseline stable even if the directory order changed.
      for(const [id,pin] of resume){
        const p=projects.find(project=>project.id===id);
        if(!p)continue;
        const options=await optionsFor(p.id);
        if(signal.aborted||ticket!==generation)return;
        const index=options.findIndex(x=>x.m.key===pin.key&&x.m.version===pin.version&&x.b.dashboard===pin.dashboard);
        if(index!==-1)selected.set(p.id,{p,options,choice:String(index)});
      }
      resume.clear();
      draw();
      document.getElementById("portfolio-refresh")?.focus();
    }catch{if(ticket===generation)unavailable();}
  }
  function unavailable(){
    resume.clear();
    reset();
    show(html`${title}<p role="alert">Access or a publication changed, or the request failed.
      Recheck membership to choose current sources.</p>
      <button id="portfolio-recheck" @click=${()=>ctx.run(load)}>Recheck membership</button>`);
    document.getElementById("portfolio-recheck")?.focus();
  }
  /** @param {Item} p @param {HTMLInputElement} trigger */
  async function toggle(p,trigger){
    if(waiting)return;
    response=undefined;
    disjoint=false;
    if(selected.delete(p.id)){draw();return;}
    if(selected.size>=5)return;
    const ticket=++generation;
    waiting=true;
    draw();
    try{
      const options=await optionsFor(p.id);
      if(ticket!==generation||signal.aborted)return;
      selected.set(p.id,{p,options,choice:""});
      waiting=false;
      draw();
      if(document.activeElement===document.body&&trigger.isConnected)trigger.focus({preventScroll:true});
    }catch{if(ticket===generation)unavailable();}
  }
  async function compare(){
    if(waiting)return;
    const choices=Array.from(selected.values());
    const selections=choices.map(x=>{
      const {m,b}=x.options[Number(x.choice)];
      return {project:x.p.id,dashboard:b.dashboard,key:m.key,version:m.version};
    });
    const ticket=++generation;
    response=undefined;
    waiting=true;
    draw();
    try{
      const result=await api("/portfolio/read","POST",{selections,from,to:until,disjoint});
      if(ticket!==generation||signal.aborted)return;
      waiting=false;
      response=result;
      draw();
      document.getElementById("portfolio-readings")?.focus();
    }catch(error){
      if(ticket!==generation)return;
      const code=/** @type {Item} */(error).code;
      const detail=/** @type {Item} */(error).detail;
      if(["incompatible_grain","negative_weight"].includes(code)&&detail?.field==="selections"&&choices[detail.row-1]){
        waiting=false;
        draw(code,choices[detail.row-1]);
        document.getElementById("portfolio-refusal")?.focus();
      }else if(["incompatible_grain","invalid_period","too_large","negative_weight"].includes(code)){
        waiting=false;
        draw("Choose a shorter period or a metric that supports ungrouped totals.");
      }else unavailable();
    }
  }
  function edited(){
    response=undefined;
    disjoint=false;
    draw();
  }
  /** @param {Item} row */
  function card(row){
    const {definition:d,total,selection}=row;
    const source=selected.get(selection.project);
    if(!source)return "";
    const board=source.options[Number(source.choice)].b;
    const point=total.points[0];
    const warning=rateWarning(point?.rate);
    const guidance=sourceGuidance(row.source);
    const days=dailyRows(total.from,total.to,row.days.points);
    const max=Math.max(0,...days.map(p=>Math.abs(p.value||0)));
    const signed=days.some(day=>day.value<0);
    const difference=mismatch(row.inputDifference);
    const pending=row.qualityState==="pending";
    const unchecked=row.qualityState==="unchecked";
    return html`<article class="panel work-form">
      <h3>${source.p.name}</h3>
      <div>${d.name} · v${d.version}</div>
      <strong class="portfolio-value">${point?.exactValue==null?"No reading":point.exactValue+" "+d.unit}</strong>
      ${warning?html`<strong>${warning}</strong>`:""}
      ${row.missingInputs?html`<strong>Partial sum · missing numeric values</strong>`:""}
      ${row.qualityVerified===false?html`<strong>Provisional · ${unchecked?
        "history outside monitoring":pending?"assessment pending":"delivery check incomplete"}</strong>
        <small>${unchecked?"Monitoring starts "+(row.monitoredFrom||"on the first assessed date")+
          ". Shorten the range or ask the lead to check earlier periods.":pending?
          "Checks are in progress. Compare again after they finish.":
          "A delivery needs attention. Ask the project lead to review the Quality inbox and correct the data."}</small>
        ${source.p.canReviewQuality?html`<a href=${projectPath(source.p.slug,unchecked?"health":"health/inbox")}>
          ${unchecked?"Review reporting windows":"Open Quality inbox"}</a>`:""}`:
        html`<small>${row.qualityState==="off"?"No reporting rule":row.qualityState==="not_due"?
          "Reporting period not yet due":"Due periods verified"}</small>`}
      <p>${total.stale?"Overdue":total.lastImportedAt?"Last upload":"No upload"}
        ${total.lastImportedAt?date(total.lastImportedAt):""}</p>
      ${guidance?html`<div><strong>Portfolio · Base metric across all groups and dates</strong>
        <p>${row.source.title} · ${guidance}</p></div>`:
        html`<small>${row.source.title} · Opens the compared dates without saved filters.</small>`}
      <small>If the dashboard changes, review the new publication.</small>
      <a href=${projectPath(source.p.slug,"overview/"+board.dashboard+"/"+row.source.page)+
        fragment({from:total.from,to:total.to},row.source.page,row.revision)} target="_blank" rel="noopener">
        ${board.name} · r${row.revision} · ${projectPath(source.p.slug)} <small>(opens in a new tab)</small></a>
      <details><summary>Definition</summary>
        <p>${d.key} · ${d.aggregation} · ${row.grain} · ${total.timeZone} · all groups</p>
        <p><strong>Published definition</strong> ${d.description?.trim()||
          "No description supplied. Confirm the population with the project lead before combining."}</p>
        <p>${formula(d.aggregation)}</p>
        ${point?.rate?html`<p>Numerator ${point.rate.numerator??"unavailable"} ·
          denominator ${point.rate.denominator??"unavailable"} ·
          ${point.rate.excluded} incomplete pairs excluded</p>`:""}
        ${d.dimensions?.length?html`<p>Available groups · ${d.dimensions.map((/** @type {string} */ key)=>
          d.schema.fields.find((/** @type {Item} */ f)=>f.key===key)?.name??key).join(", ")}</p>`:""}
        ${difference?html`<p><strong>${difference} differs from the first project.</strong></p>`:""}
      </details>
      <details><summary>Daily trend · ${d.unit}</summary>
        ${row.days.points.length===0?html`<p>No observations in this period.</p>`:html`
        <p>${signed?"Zero is centered. Negative values extend left, positive values right. ":""}Bars use this project’s scale. Dashed spans mark gaps or unavailable values.</p>
        <div class="portfolio-days" tabindex="0" role="region" aria-label=${source.p.name+" daily values"}>
          ${days.map(day=>{
            if(day.missingDays)return html`<div class="trend-missing">
              <span><time>${day.date}</time>${day.missingDays>1?html` to <time>${day.through}</time>`:""}</span>
              <span>${day.missingDays} missing ${day.missingDays===1?"day":"days"}</span>
              <span class="trend-track gap" aria-hidden="true"></span>
            </div>`;
            const mark=bar(day.value,max,signed);
            const note=rateWarning(day.rate);
            return html`<div><time>${day.date}</time><span>${day.exactValue??"No value"}${day.missingSummand?" · Partial sum":""}</span>
              ${note?html`<small class="trend-note">${note}</small>`:""}
              <span class=${"trend-track "+mark.state+(signed?" signed":"")} aria-hidden="true">
                <i style=${"left:"+mark.left+"%;width:"+mark.width+"%"}></i>
              </span></div>`;
          })}
        </div>`}</details>
    </article>`;
  }
  /** @param {Item} source @param {string} code */
  function refused(source,code){
    const {m,b}=source.options[Number(source.choice)];
    return html`<div id="portfolio-refusal" role="alert" tabindex="-1">
      <p><strong>${source.p.name} · ${m.name}</strong>
        ${code==="negative_weight"?"has a negative weight. Ask the project lead to correct the weight and compare again.":
          "needs one prepared value for the whole period. The selected data cannot produce an ungrouped total."}</p>
      <small>This source opens with dashboard defaults because the comparison failed.</small>
      <div class="row"><a href=${projectPath(source.p.slug,"overview/"+b.dashboard)}
        target="_blank" rel="noopener">Open ${b.name} · ${projectPath(source.p.slug)} in a new tab</a>
        ${selected.size>1?html`<button @click=${()=>ctx.run(async()=>{
          selected.delete(source.p.id);
          disjoint=false;
          await compare();
        })}>Retry without ${source.p.name}</button>`:""}</div></div>`;
  }
  /** @param {string} [error] @param {Item} [failed] */
  function draw(error="",failed){
    const rows=Array.from(selected.values());
    const problem=periodError(from,until);
    const valid=rows.length&&rows.every(x=>x.choice!=="")&&!problem;
    show(html`${title}
      <section class="panel work-form portfolio">
        <div class="row"><strong>Choose up to five projects</strong>
          <button id="portfolio-refresh" @click=${()=>{remember();ctx.run(load);}}>Refresh membership</button></div>
        <p>Compare published metric versions over the same local dates. Dashboard filters do not apply.</p>
        ${projects.length?html`<div class="row">${projects.map(p=>html`<label>
          <input type="checkbox" .checked=${selected.has(p.id)}
            ?disabled=${waiting||rows.length===5&&!selected.has(p.id)}
            @change=${(/** @type {Event} */ event)=>{
              const trigger=/** @type {HTMLInputElement} */(event.currentTarget);
              ctx.run(()=>toggle(p,trigger));
            }}>${p.name}</label>`)}</div>`:
          html`<p>No active project memberships.</p>`}
        ${repeat(rows,x=>x.p.id,x=>html`<label>${x.p.name}
          <select aria-label=${"Metric for "+x.p.name} ?disabled=${waiting||!x.options.length}
            @change=${(/** @type {Event} */ e)=>{x.choice=/** @type {HTMLSelectElement} */(e.target).value;edited();}}>
            <option value="" .selected=${!x.choice}>${x.options.length?"Choose a metric and dashboard":"No eligible publications"}</option>
            ${x.options.map((/** @type {Item} */ opt,/** @type {number} */ i)=>html`<option value=${String(i)}
              .selected=${x.choice===String(i)}>${opt.m.name} · ${opt.m.key} v${opt.m.version} · ${opt.m.unit} · ${opt.b.name}</option>`)}
          </select>
          ${x.choice!==""?html`<small class="portfolio-pin">${x.options[Number(x.choice)].m.name} ·
            v${x.options[Number(x.choice)].m.version} · ${x.options[Number(x.choice)].m.unit} ·
            ${x.options[Number(x.choice)].b.name}</small>`:""}</label>`)}
        ${rows.length?html`<div class="portfolio-dates">
          <label>From<input type="date" required aria-describedby="portfolio-period"
            aria-invalid=${String(!validDate(from))} .value=${from} ?disabled=${waiting}
            @change=${(/** @type {Event} */ e)=>{from=/** @type {HTMLInputElement} */(e.target).value;edited();}}></label>
          <label>Until (exclusive)<input type="date" required aria-describedby="portfolio-period"
            aria-invalid=${String(!validDate(until)||!!problem&&validDate(from))} .value=${until} ?disabled=${waiting}
            @change=${(/** @type {Event} */ e)=>{until=/** @type {HTMLInputElement} */(e.target).value;edited();}}></label>
        </div><small id="portfolio-period" class=${problem?"period-error":""} aria-live="polite">
          ${problem||"Choose 1 to 731 days. Each period starts at local midnight."}</small>`:""}
        ${rows.length>1?html`<label><input type="checkbox" .checked=${disjoint} ?disabled=${waiting}
          @change=${(/** @type {Event} */ e)=>{
            disjoint=/** @type {HTMLInputElement} */(e.target).checked;
            response=undefined;
            draw();
          }}>Combine where supported. I confirm these populations do not overlap.</label>`:""}
        ${rows.length?html`<div><button class="primary" ?disabled=${waiting||!valid}
          @click=${()=>ctx.run(compare)}>Compare readings</button></div>`:""}
        ${waiting?html`<p role="status">Loading current publications…</p>`:""}
        ${failed?refused(failed,error):""}
        ${!failed&&error?html`<p role="alert">${error}</p>`:""}
      </section>
      ${response?html`<section class="portfolio" id="portfolio-readings" tabindex="-1">
        <h2>${from} to ${until} exclusive</h2>
        ${summary(response)}
        <div class="portfolio-results">${repeat(/** @type {Item[]} */(response.rows),row=>row.selection.project,card)}</div>
      </section>`:""}`);
  }
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden){remember();reset();show(html`<p>Rechecking membership…</p>`);}
    else ctx.run(load);
  },{signal});
  await load();
}
