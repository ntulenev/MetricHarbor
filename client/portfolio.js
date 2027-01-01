import {html,all,heading,date} from "./ui.js";
import {projectPath} from "./routes.js";
import {bar,formula,mismatch} from "./portfolio-reading.js";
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
    return metrics.filter(m=>m.aggregation!=="percentOfTotal")
      .flatMap(m=>m.publications.map((/** @type {Item} */ b)=>({m,b})));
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
      projects=list.filter(p=>!p.archived);
      for(const p of projects){
        const pin=resume.get(p.id);
        if(!pin)continue;
        const options=await optionsFor(p.id);
        if(signal.aborted||ticket!==generation)return;
        const index=options.findIndex(x=>x.m.key===pin.key&&x.m.version===pin.version&&x.b.dashboard===pin.dashboard);
        if(index!==-1)selected.set(p.id,{p,options,choice:String(index)});
      }
      resume.clear();
      draw();
    }catch{if(ticket===generation)unavailable();}
  }
  function unavailable(){
    resume.clear();
    reset();
    show(html`${title}<p role="alert">Access or a publication changed, or the request failed.
      Recheck membership to choose current sources.</p>
      <button @click=${()=>ctx.run(load)}>Recheck membership</button>`);
  }
  /** @param {Item} p */
  async function toggle(p){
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
      if(["incompatible_grain","invalid_period","too_large","negative_weight"].includes(code)){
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
    const days=/** @type {Item[]} */(row.days.points);
    const max=Math.max(0,...days.map(p=>Math.abs(p.value||0)));
    const signed=days.some(day=>day.value<0);
    const difference=mismatch(row.inputDifference);
    return html`<article class="panel work-form">
      <h3>${source.p.name}</h3>
      <div>${d.name} · v${d.version}</div>
      <strong class="portfolio-value">${point?.exactValue==null?"No reading":point.exactValue+" "+d.unit}</strong>
      ${row.qualityVerified===false?html`<strong>Provisional · ${row.qualityState==="unchecked"?
        "history outside monitoring":"delivery check incomplete"}</strong>
        <small>${row.monitoredFrom?"Monitoring starts "+row.monitoredFrom+". ":""}Shorten the range or ask the lead to check earlier periods.</small>`:
        html`<small>${row.qualityState==="off"?"No reporting rule":row.qualityState==="not_due"?
          "Reporting period not yet due":"Due periods verified"}</small>`}
      <p>${total.stale?"Overdue":total.lastImportedAt?"Last upload":"No upload"}
        ${total.lastImportedAt?date(total.lastImportedAt):""}</p>
      <a href=${projectPath(source.p.slug,"overview/"+board.dashboard)}>${board.name} · r${row.revision}</a>
      <details><summary>Definition</summary>
        <p>${d.key} · ${d.aggregation} · ${row.grain} · ${total.timeZone} · all groups</p>
        <p>${formula(d.aggregation)}</p>
        ${difference?html`<p><strong>${difference} differs from the first project.</strong></p>`:""}
        ${d.description?html`<p>${d.description}</p>`:""}
      </details>
      <details><summary>Daily trend · ${d.unit}</summary>
        <p>${signed?"Zero is centered. Negative values extend left, positive values right. ":""}Bars use this project’s scale. Missing dates have no observation.</p>
        <div class="portfolio-days" tabindex="0" role="region" aria-label=${source.p.name+" daily values"}>
          ${days.map(day=>{
            const mark=bar(day.value,max,signed);
            return html`<div><time>${day.date}</time><span>${day.exactValue??"Missing"}</span>
              <span class=${"trend-track "+mark.state+(signed?" signed":"")} aria-hidden="true">
                <i style=${"left:"+mark.left+"%;width:"+mark.width+"%"}></i>
              </span></div>`;
          })}
        </div></details>
    </article>`;
  }
  function draw(error=""){
    const rows=Array.from(selected.values());
    const valid=rows.length&&rows.every(x=>x.choice!=="")&&from&&until&&
      until>from&&(Date.parse(until)-Date.parse(from))/86400000<=731;
    show(html`${title}
      <section class="panel work-form portfolio">
        <div class="row"><strong>Choose up to five projects</strong>
          <button @click=${()=>{remember();ctx.run(load);}}>Refresh membership</button></div>
        <p>Compare published metric versions over the same local dates. Dashboard filters do not apply.</p>
        ${projects.length?html`<div class="row">${projects.map(p=>html`<label>
          <input type="checkbox" .checked=${selected.has(p.id)}
            ?disabled=${waiting||rows.length===5&&!selected.has(p.id)}
            @change=${()=>ctx.run(()=>toggle(p))}>${p.name}</label>`)}</div>`:
          html`<p>No active project memberships.</p>`}
        ${rows.map(x=>html`<label>${x.p.name}
          <select aria-label=${"Metric for "+x.p.name} ?disabled=${waiting||!x.options.length}
            @change=${(/** @type {Event} */ e)=>{x.choice=/** @type {HTMLSelectElement} */(e.target).value;edited();}}>
            <option value="" ?selected=${!x.choice}>${x.options.length?"Choose a metric and dashboard":"No eligible publications"}</option>
            ${x.options.map((/** @type {Item} */ opt,/** @type {number} */ i)=>html`<option value=${String(i)}
              ?selected=${x.choice===String(i)}>${opt.m.name} · ${opt.m.key} v${opt.m.version} · ${opt.m.unit} · ${opt.b.name}</option>`)}
          </select>
          ${x.choice!==""?html`<small class="portfolio-pin">${x.options[Number(x.choice)].m.name} ·
            ${x.options[Number(x.choice)].b.name}</small>`:""}</label>`)}
        ${rows.length?html`<div class="row">
          <label>From<input type="date" .value=${from} ?disabled=${waiting}
            @change=${(/** @type {Event} */ e)=>{from=/** @type {HTMLInputElement} */(e.target).value;edited();}}></label>
          <label>Until (exclusive)<input type="date" .value=${until} ?disabled=${waiting}
            @change=${(/** @type {Event} */ e)=>{until=/** @type {HTMLInputElement} */(e.target).value;edited();}}></label>
        </div><small>Choose 1 to 731 days. Each period starts at local midnight.</small>`:""}
        ${rows.length>1?html`<label><input type="checkbox" .checked=${disjoint} ?disabled=${waiting}
          @change=${(/** @type {Event} */ e)=>{
            disjoint=/** @type {HTMLInputElement} */(e.target).checked;
            response=undefined;
            draw();
          }}>Combine where supported. I confirm these populations do not overlap.</label>`:""}
        ${rows.length?html`<div><button class="primary" ?disabled=${waiting||!valid}
          @click=${()=>ctx.run(compare)}>Compare readings</button></div>`:""}
        ${waiting?html`<p role="status">Loading current publications…</p>`:""}
        ${error?html`<p role="alert">${error}</p>`:""}
      </section>
      ${response?html`<section class="portfolio" id="portfolio-readings" tabindex="-1">
        <h2>${from} to ${until} exclusive</h2>
        ${summary(response)}
        <div class="portfolio-results">${response.rows.map(card)}</div>
      </section>`:""}`);
  }
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden){remember();reset();show(html`<p>Rechecking membership…</p>`);}
    else ctx.run(load);
  },{signal});
  await load();
}
