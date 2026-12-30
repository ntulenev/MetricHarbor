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
    ${last?html`<p>${rule.period==="daily"?"Day":"Week"} starting ${last.window.start} · ${dataset.timeZone}
      · due ${date(last.window.due)} · ${last.rows} of ${rule.minimumRows} minimum rows</p>
      ${last.missing.length?html`<p>Missing ${rule.groupField} · ${last.missing.join(", ")}</p>`:""}`:""}
    ${manage?html`<form class="row" @submit=${submit(ctx,async d=>{
      const enabled=d.period!=="off";
      const groups=enabled?d.groups.split(/\r?\n/).map(x=>x.trim()).filter(Boolean):[];
      if(enabled&&!!d.groupField!==!!groups.length)throw Error("Choose a text field and enter at least one group.");
      await ctx.api("/quality/rules/"+dataset.id,"PUT",{period:d.period,graceHours:enabled?Number(d.grace):0,
        minimumRows:enabled?Number(d.minimum):1,groupField:enabled&&d.groupField||null,groups},saved?.revision||1);
      ctx.refresh();
    })}>
      ${select("Report period","period",[["off","Off"],["daily","Daily"],["weekly","Weekly · starts Monday"]],rule?.period||"off")}
      <label>Grace hours<input type="number" name="grace" min="0" max="168" required .value=${String(rule?.graceHours??6)}></label>
      <label>Minimum rows<input type="number" name="minimum" min="1" max="1000000" required
        .value=${String(rule?.minimumRows??1)}></label>
      ${select("Group field","groupField",[["","No group check"],...columns.map(f=>[f.key,f.name])],rule?.groupField||"")}
      <label>Required groups · one per line<textarea name="groups" rows="3" .value=${rule?.groups.join("\n")||""}></textarea></label>
      <button>Save reporting rule</button>
    </form><small>Checks the latest period after midnight in ${dataset.timeZone}, plus grace hours.
      Group names are case-sensitive. The import schedule is independent.</small>`:""}
  </details>`;
}
