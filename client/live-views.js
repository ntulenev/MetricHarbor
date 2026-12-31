import {html,render,submit} from "./ui.js";
import {projectPath} from "./routes.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Item} period @param {string} policy */
export function selection(period,policy){
  const filters=Object.entries(period)
    .filter(([key,value])=>key.startsWith("filter.")&&value&&value.length)
    .map(([key,value])=>({field:key.slice(7),values:Array.isArray(value)?[...value]:[value]}));
  return {from:period.from,to:period.to,period:policy,filters};
}

/** @param {Item} view @returns {Item} */
export function effective(view){
  const {from,to,filters}=view.selection;
  return {from,to,...Object.fromEntries(filters.map((/** @type {Item} */ f)=>
    ["filter."+f.field,f.values.length===1?f.values[0]:[...f.values]]))};
}

/** @param {string} slug @param {Item} view */
export function viewPath(slug,view){
  return projectPath(slug,"overview/"+view.dashboard+"/"+view.page)+"#view=saved-"+view.id;
}

/** @param {string} hash */
export function savedId(hash){
  const found=/^#view=saved-([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/i.exec(hash);
  return found?.[1];
}

/** Compare the stable bindings before a publication or explicit repair.
 * @param {Item} view @param {Item[]} pages @param {Item[]} metrics */
export function impact(view,pages,metrics){
  const page=pages.find(p=>p.id===view.page);
  if(!page)return ["The saved page was removed."];
  const widgets=page.sections.flatMap((/** @type {Item} */ s)=>s.widgets);
  const warnings=new Set();
  for(const filter of view.selection.filters){
    const linked=widgets.filter((/** @type {Item} */ w)=>w.filterField===filter.field||
      w.filters?.includes(filter.field));
    if(!linked.length)warnings.add("Filter removed · "+filter.values.join(", "));
    for(const w of linked){
      const metric=metrics.find(m=>m.id===w.metricId&&m.version===w.metricVersion);
      const field=metric?.schema.fields.find((/** @type {Item} */ f)=>f.id===filter.field);
      if(!field)warnings.add("Review the linked dimension on "+w.title+".");
      else if(field.allowed?.length){
        const removed=filter.values.filter((/** @type {string} */ v)=>!field.allowed.includes(v));
        if(removed.length)warnings.add("Retired choices for "+field.name+" · "+removed.join(", "));
      }
    }
  }
  return [...warnings];
}

/** @param {Item[]} items @param {Item[]} pages @param {Item[]} metrics */
export function publicationImpact(items,pages,metrics){
  const team=items.filter(v=>v.team);
  const errors=team.map(v=>({view:v,notes:impact(v,pages,metrics)})).filter(e=>e.notes.length);
  const affected=errors.slice(0,5).map(e=>e.view.name+" — "+e.notes[0]);
  return "\nSaved views require review after publication. Team views · "+team.length+
    (errors.length?" · Broken selections · "+errors.length+"\n"+affected.join("\n"):"");
}

/** Keep the same disclosure across page changes. Opening it updates only its own contents.
 * @param {Context} ctx @param {Item} board @param {Item[]} items @param {Item[]} metrics
 * @param {()=>void} redraw @param {boolean} partial */
export function createViewMenu(ctx,board,items,metrics,redraw,partial){
  const menu=document.createElement("details");
  menu.className="live-views";
  let loading=false,failed=false;
  /** @type {()=>unknown} */
  let contents;
  function show(){
    const focused=menu.querySelector("summary")===document.activeElement;
    render(partial?html`<summary>My views · Team views</summary>
      ${failed?html`<p role="alert">Could not load saved views.
        <button @click=${load}>Retry</button></p>`:html`<small role="status">Loading views…</small>`}`:contents(),
      menu);
    if(focused)menu.querySelector("summary")?.focus({preventScroll:true});
  }
  async function load(){
    if(!partial||loading||ctx.signal.aborted)return;
    loading=true;
    failed=false;
    show();
    try{
      const list=await ctx.api("/views?dashboard="+board.id,"GET",undefined,undefined,ctx.signal);
      if(ctx.signal.aborted)return;
      items.splice(0,items.length,...list);
      partial=false;
    }catch{
      failed=true;
    }finally{
      loading=false;
      if(!ctx.signal.aborted)show();
    }
  }
  menu.ontoggle=()=>{if(menu.open)void load();};
  /** @param {Item} page @param {Item} period @param {Item|undefined} local */
  return (page,period,local)=>{
    contents=()=>viewContents(ctx,board,items,page,period,metrics,redraw,local);
    show();
    return menu;
  };
}

/** @param {Context} ctx @param {Item} board @param {Item[]} items
 * @param {Item} page @param {Item} period @param {Item[]} metrics
 * @param {()=>void} redraw @param {Item|undefined} local */
function viewContents(ctx,board,items,page,period,metrics,redraw,local){
  const path="/views?dashboard="+board.id;
  const editor=["admin","editor"].includes(ctx.project.role);
  const list=items.filter(v=>v.page===page.id&&!v.team);
  const shared=items.filter(v=>v.page===page.id&&v.team);
  const orphans=items.filter(v=>!board.design.pages.some((/** @type {Item} */ p)=>p.id===v.page));
  const pending=[...list,...shared,...orphans].filter(v=>v.publication!==board.revision).length;
  /** @param {Item} v @param {Event} event */
  async function copy(v,event){
    const button=/** @type {HTMLButtonElement} */(event.currentTarget);
    const url=location.origin+viewPath(ctx.project.slug,v);
    try{
      await navigator.clipboard.writeText(url);
      button.textContent="Link copied";
    }catch{window.prompt("Copy this members-only link",url);}
  }
  async function refresh(){
    const next=await ctx.api(path,"GET",undefined,undefined,ctx.signal);
    if(ctx.signal.aborted)return;
    items.splice(0,items.length,...next);
    redraw();
  }
  /** Check only on mutation so opening a dashboard never waits for the schedule list.
   * @param {Item} v */
  async function dependency(v){
    const schedules=await ctx.api("/reviews","GET",undefined,undefined,ctx.signal);
    const schedule=schedules.find((/** @type {Item} */ s)=>s.view===v.id);
    if(!schedule)return "";
    return "\nThe "+schedule.cadence.frequency+" report schedule for "+v.name+
      (schedule.cadence.enabled?" will pause.":" is already paused.")+
      " An administrator can set up future drafts in Report reviews.";
  }
  /** @param {Item} data @param {Item} [original] */
  async function save(data,original){
    if(original?.team){
      const warning=await dependency(original);
      if(ctx.signal.aborted||warning&&!confirm("Save changes to the team view?"+warning))return;
    }
    const body={name:data.name,dashboard:board.id,page:page.id,publication:board.revision,
      selection:data.selection,default:!!data.default,team:original?.team??!!data.team};
    await ctx.api(original?"/views/"+original.id:"/views",original?"PUT":"POST",body,original?.revision);
    await refresh();
  }
  /** @param {Item} v */
  function row(v){
    const stale=v.publication!==board.revision;
    const warnings=stale?impact(v,board.design.pages,metrics):[];
    return html`<li><div><strong>${v.name}</strong> ${v.default?"· Default":""}
      <small>${v.selection.from} – ${v.selection.to} (exclusive) · ${v.selection.filters.length} filters</small>
      ${stale?html`<strong>Review required</strong>
        <small>${v.team&&!editor?"Ask an editor to review this view.":"Review the new publication in Manage."}</small>
        ${warnings.map(note=>html`<small>${note}</small>`)}`:""}</div>
      <div class="row">
        ${stale?html`<button disabled>Open</button>`:
          html`<a class="button" href=${viewPath(ctx.project.slug,v)}>Open</a>`}
        ${v.team?html`<button ?disabled=${stale} @click=${(/** @type {Event} */e)=>copy(v,e)}>Copy team link</button>
          <button ?disabled=${stale} @click=${()=>ctx.run(()=>save({name:v.name,selection:v.selection}))}>
            Save personal copy</button>`:""}
        ${!v.team||editor?html`<details><summary>Manage</summary>
          ${stale?html`<p>Saved selection · ${v.selection.filters.length?
            v.selection.filters.map((/** @type {Item} */ f)=>f.values.join(" or ")).join(" · "):"All values"}</p>`:""}
          <form class="row" @submit=${submit(ctx,async d=>{
            if(stale&&d.action!=="replace"&&(warnings.length||
              !confirm("Confirm these dates and filters on the new publication?")))return;
            if(d.action==="replace"&&!confirm("Use this page and its current dates and filters? "+
              "Saved filters missing from this page will be removed."))return;
            await save({name:d.name,selection:d.action==="replace"?selection(period,"fixed"):v.selection,
              default:d.action!=="copy"&&d.default==="on"},d.action==="copy"?undefined:v);
          })}>
            <label>View name<input required maxlength="160" name="name" .value=${v.name}></label>
            ${v.team?"":html`<label><input name="default" type="checkbox" .checked=${v.default}> Default for this page</label>`}
            <button ?disabled=${warnings.length>0} name="action" value="save">
              ${stale?"Confirm on new publication":"Save changes"}</button>
            ${v.team?"":html`<button ?disabled=${stale} name="action" value="copy">Duplicate</button>`}
            <button name="action" value="replace">
              ${v.page===page.id?"Replace with current filters":"Use this page and filters"}</button>
          </form>
          <button @click=${()=>ctx.run(async()=>{
            const warning=v.team?"Revoke this view and all its links for the team?"+await dependency(v):
              "Delete this saved view?";
            if(ctx.signal.aborted||!confirm(warning))return;
            await ctx.api("/views/"+v.id,"DELETE",undefined,v.revision);
            await refresh();
          })}>${v.team?"Revoke team view":"Delete view"}</button>
        </details>`:""}
      </div></li>`;
  }
  return html`<summary>My views · ${list.length} · Team views · ${shared.length}
    ${pending?" · Review required · "+pending:""}</summary>
    <div class="live-body">
      <small>Save dates and filters for this page across your devices. Data stays live.</small>
      <form class="row" @submit=${submit(ctx,async (d,f)=>{
        const team=d.action==="publish";
        if(team&&!confirm("Share these dates and filters with all current project members?"))return;
        await save({name:d.name,selection:selection(period,d.policy),default:!team&&d.default==="on",team});
        f.reset();
      })}>
        <label>View name<input required maxlength="160" name="name" placeholder="Monthly review"></label>
        <label>Period<select name="policy">
          <option value="fixed">Current dates</option>
          <option value="previousMonth">Last complete month (UTC)</option>
          <option value="previousQuarter">Last complete quarter (UTC)</option>
        </select></label>
        <label><input type="checkbox" name="default"> Default for this page</label>
        <button class="primary" name="action" value="save">Save view</button>
        ${editor?html`<button name="action" value="publish">Publish team view</button>`:""}
      </form>
      ${local?html`<button @click=${()=>ctx.run(()=>save({name:"Imported view",
        selection:selection(local,"fixed")}))}>Import this browser’s saved view</button>`:""}
      ${orphans.length?html`<section><h3>Removed pages</h3><ul>${orphans.map(row)}</ul></section>`:""}
      ${list.length?html`<section><h3>My views</h3><ul>${list.map(row)}</ul></section>`:""}
      ${shared.length?html`<section><h3>Team views</h3><ul>${shared.map(row)}</ul></section>`:""}
    </div>`;
}
