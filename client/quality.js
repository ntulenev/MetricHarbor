import {reportingRule} from "./reporting.js";
import {html,select,submit,date} from "./ui.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {string} code */
export function finding(code){
  return /** @type {Record<string,string>} */({
    missing_delivery:"Missing delivery",old_observations:"Only older data delivered",
    missing_groups:"Missing groups",incomplete:"Too few observations",complete:"Complete"
  })[code]||code;
}

/** @param {Context} ctx @param {Item} dataset @param {Item|undefined} saved @param {boolean} manage */
export function ruleEditor(ctx,dataset,saved,manage){
  const rule=saved?.rule;
  const last=saved?.latest;
  const columns=/** @type {Item[]} */(dataset.fields||[]).filter(f=>f.type==="text");
  return html`<details class="quality-rule">
    <summary>Reporting window · ${last?finding(last.status):"Off"}</summary>
    ${last?html`<p>${rule.period==="daily"?"Day":rule.period==="monthly"?"Month":"Week"} starting ${last.window.start} · ${dataset.timeZone}
      · due ${date(last.window.due)} · ${last.rows} of ${rule.minimumRows} minimum rows</p>
      ${last.missing.length?html`<p>Missing ${rule.groupField} · ${last.missing.join(", ")}</p>`:""}`:""}
    ${manage?html`<form class="row" @submit=${submit(ctx,async d=>{
      const input=reportingRule(d);
      if(saved?.latest&&input.period==="off"&&!confirm("Turn off this rule and retire its active issues?"))return;
      await ctx.api("/quality/rules/"+dataset.id,"PUT",input,saved?.revision||1);
      ctx.refresh();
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
      output.textContent=count?count+" earlier periods queued. Review results in the Quality inbox.":"Already monitored from this date.";
    })}>
      <label>Check earlier periods from<input name="start" type="date" required max=${last.window.start}></label>
      <button>Queue history check</button><output></output>
      <small>Include the full period containing this date. Check up to 731 earlier days at a time.</small>
    </form>`:""}
  </details>`;
}
