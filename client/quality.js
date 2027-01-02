import {projectPath} from "./routes.js";
import {reportingRule} from "./reporting.js";
import {ref} from "lit-html/directives/ref.js";
import {keyed} from "lit-html/directives/keyed.js";
import {html,render,select,submit,date} from "./ui.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {string} code */
export function finding(code){
  return /** @type {Record<string,string>} */({
    missing_delivery:"Missing delivery",old_observations:"Only older data delivered",
    missing_groups:"Missing groups",incomplete:"Too few observations",complete:"Complete"
  })[code]||code;
}

/** @param {Context} ctx @param {Item} dataset @param {Item|undefined} saved @param {boolean} manage @param {boolean} [open] */
export function ruleEditor(ctx,dataset,saved,manage,open=false){
  return html`<div ${ref(element=>{
    if(element instanceof HTMLDivElement)renderRule(element,ctx,dataset,saved,manage,open);
  })}></div>`;
}

/** Keep conflict resolution local to one dataset so neighboring drafts survive.
 * @param {HTMLDivElement} host @param {Context} ctx @param {Item} dataset
 * @param {Item|undefined} saved @param {boolean} manage @param {boolean} [open] */
function renderRule(host,ctx,dataset,saved,manage,open=false){
  const rule=saved?.rule;
  const last=saved?.latest;
  /** @param {Item} progress */
  const status=progress=>"Monitoring from "+progress.monitoredFrom+" · "+
    (progress.pendingPeriods?progress.pendingPeriods+" periods pending":"No pending checks");
  let request=0;
  /** @param {Item} result */
  const period=result=>(rule?.period==="daily"?"Day":rule?.period==="monthly"?"Month":"Week")+
    " starting "+result.window.start+" · "+dataset.timeZone+" · due "+date(result.window.due)+
    " · "+result.rows+" of "+rule?.minimumRows+" minimum rows";
  /** @param {Item} result */
  const groups=result=>result.missing.length?"Missing "+rule?.groupField+" · "+result.missing.join(", "):"";
  /** @param {Item} current @param {boolean} keep */
  function resolve(current,keep){
    const original=host.querySelector("form");
    const draft=keep&&original?new FormData(original):null;
    renderRule(host,ctx,dataset,current,manage,true);
    const form=host.querySelector("form");
    if(form&&draft)for(const [name,value] of draft){
      const field=form.elements.namedItem(name);
      if(field instanceof HTMLInputElement||field instanceof HTMLSelectElement||field instanceof HTMLTextAreaElement)
        field.value=String(value);
    }
    form?.querySelector("select")?.focus();
  }
  /** @param {Item} current */
  function conflict(current){
    const slot=host.querySelector(".rule-conflict");
    if(!(slot instanceof HTMLElement))return;
    const updated=current.rule;
    for(const button of host.querySelectorAll("button:not([type=button])"))button.setAttribute("disabled","");
    const summary=host.querySelector("summary");
    if(summary)summary.textContent="Reporting window · Rule changed";
    host.querySelector(".rule-evidence")?.setAttribute("hidden","");
    render(html`<p role="alert">Another session changed this rule. Your draft is still here.
      Review the saved settings before continuing.</p>
      <p>Saved revision ${current.revision} · ${updated.period}
        ${updated.period==="off"?"":html` · Minimum rows ${updated.minimumRows} ·
          ${updated.graceBusinessDays||0} extra weekdays · ${updated.graceHours} grace hours
          ${updated.groupField?html` · ${updated.groupField} · ${updated.groups.join(", ")}`:""}`}</p>
      <div class="row"><button type="button" @click=${()=>resolve(current,false)}>Use saved settings</button>
        <button type="button" @click=${()=>resolve(current,true)}>Keep my draft</button></div>
      <small>Keeping the draft does not save it. Review it and select Save reporting rule to apply it.</small>`,slot);
  }
  /** @param {HTMLFormElement} form */
  async function refreshProgress(form){
    const ticket=++request;
    const rules=await ctx.api("/quality/rules");
    if(ticket!==request||ctx.signal.aborted||!form.isConnected)return;
    const current=rules.find((/** @type {Item} */ r)=>r.dataset===dataset.id);
    if(!current)throw Error("Rule unavailable. Copy your draft before reloading the project.");
    if(!saved||current.revision!==saved.revision){conflict(current);return;}
    if(!current.latest)return;
    const editor=form.closest("details");
    if(!editor)return;
    const result=current.latest;
    for(const [selector,text] of [["summary","Reporting window · "+finding(result.status)],
      [".window-period",period(result)],[".missing-groups",groups(result)],[".monitoring",status(current)]]){
      const element=editor.querySelector(selector);
      if(element){element.textContent=text;element.toggleAttribute("hidden",!text);}
    }
    const start=form.querySelector("input[name=start]");
    if(start)start.setAttribute("max",result.window.start);
    Object.assign(saved,current);
    return current;
  }
  const columns=/** @type {Item[]} */(dataset.fields||[]).filter(f=>f.type==="text");
  render(keyed({},html`<details class="quality-rule" ?open=${open}>
    <summary>Reporting window · ${last?finding(last.status):"Off"}</summary>
    <div class="rule-conflict"></div>
    ${last&&saved?html`<div class="rule-evidence" aria-live="polite" aria-atomic="true">
      <p class="window-period">${period(last)}</p>
      <p class="missing-groups" ?hidden=${!last.missing.length}>${groups(last)}</p>
      <p class="monitoring">${status(saved)}</p></div>
      <a href=${projectPath(ctx.project.slug,"health/inbox")}>Review delivery issues</a>`:""}
    ${manage?html`<form class="row" @submit=${submit(ctx,async (d,form)=>{
      const input=reportingRule(d);
      if(saved?.latest&&input.period==="off"&&!confirm("Turn off this rule and retire its active issues?"))return;
      try{
        const committed=await ctx.api("/quality/rules/"+dataset.id,"PUT",input,saved?.revision||1);
        if(!ctx.signal.aborted&&form.isConnected)resolve(committed,false);
      }catch(error){
        if(/** @type {Item} */(error).status!==412)throw error;
        await refreshProgress(form);
      }
    })}>
      ${select("Report period","period",[["off","Off"],["daily","Daily"],["weekly","Weekly · starts Monday"],["monthly","Calendar month"]],rule?.period||"off")}
      <label>Extra weekdays<input type="number" name="weekdays" min="0" max="20" required
        .value=${String(rule?.graceBusinessDays??0)}></label>
      <label>Grace hours<input type="number" name="grace" min="0" max="168" required .value=${String(rule?.graceHours??6)}></label>
      <label>Minimum rows<input type="number" name="minimum" min="1" max="1000000" required
        .value=${String(rule?.minimumRows??1)}></label>
      ${select("Group field","groupField",[["","No group check"],...columns.map(f=>[f.key,f.name])],rule?.groupField||"")}
      <label>Required groups · one per line<textarea name="groups" rows="3" .value=${rule?.groups.join("\n")||""}></textarea></label>
      <button>Save reporting rule</button>
    </form><small>Checks the latest period after midnight in ${dataset.timeZone}, plus extra weekdays (Monday to Friday) and grace hours.
      Group names are case-sensitive. The import schedule is independent.</small>`:""}
    ${manage&&last?html`<form class="row" @submit=${submit(ctx,async (d,form)=>{
      const output=form.querySelector("output");
      if(!output)return;
      output.textContent="";
      const count=await ctx.api("/quality/rules/"+dataset.id+"/history?from="+d.start,"POST",{},saved?.revision);
      const current=await refreshProgress(form);
      if(current)output.textContent=count?count+" earlier periods queued.":current.pendingPeriods?
        "Already monitored. Checks are still pending.":"Already monitored. All queued checks have finished.";
    })}>
      <label>Check earlier periods from<input name="start" type="date" required max=${last.window.start}></label>
      <button>Queue history check</button>
      <button type="button" @click=${(/** @type {Event} */ event)=>{
        const form=/** @type {HTMLButtonElement} */(event.currentTarget).form;
        if(form)ctx.run(async()=>{
          const output=form.querySelector("output");
          if(output)output.textContent="";
          await refreshProgress(form);
        });
      }}>Refresh queue</button><output></output>
      <small>Include the full period containing this date. Check up to 731 earlier days at a time.</small>
    </form>`:""}
  </details>`),host);
}
