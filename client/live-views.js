import {html,submit} from "./ui.js";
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

/** @param {Context} ctx @param {Item} board @param {Item[]} items
 * @param {Item} page @param {Item} period @param {(next:Item)=>void} apply
 * @param {()=>void} redraw @param {Item|undefined} local */
export function viewMenu(ctx,board,items,page,period,apply,redraw,local){
  const path="/views?dashboard="+board.id;
  const list=items.filter(v=>v.page===page.id);
  async function refresh(){
    const next=await ctx.api(path,"GET",undefined,undefined,ctx.signal);
    if(ctx.signal.aborted)return;
    items.splice(0,items.length,...next);
    redraw();
  }
  /** @param {Item} data @param {Item} [original] */
  async function save(data,original){
    const body={name:data.name,dashboard:board.id,page:page.id,publication:board.revision,
      selection:data.selection,default:!!data.default,team:false};
    await ctx.api(original?"/views/"+original.id:"/views",original?"PUT":"POST",body,original?.revision);
    await refresh();
  }
  /** @param {Item} v */
  function row(v){
    const stale=v.publication!==board.revision;
    return html`<li><div><strong>${v.name}</strong> ${v.default?"· Default":""}
      <small>${v.selection.from} – ${v.selection.to} (exclusive) · ${v.selection.filters.length} filters</small>
      ${stale?html`<small>Publication changed. Review your filters and replace this view.</small>`:""}</div>
      <div class="row">
        <button ?disabled=${stale} @click=${()=>ctx.run(async()=>{
          const opened=await ctx.api("/views/"+v.id,"GET",undefined,undefined,ctx.signal);
          if(opened.publication!==board.revision||opened.page!==page.id)throw Error("Reload this dashboard.");
          if(!ctx.signal.aborted)apply(effective(opened));
        })}>Open</button>
        <details><summary>Manage</summary>
          <form class="row" @submit=${submit(ctx,async d=>{
            if(d.action==="replace"&&!confirm("Replace saved dates and filters with the current selection?"))return;
            await save({name:d.name,selection:d.action==="replace"?selection(period,"fixed"):v.selection,
              default:d.action!=="copy"&&d.default==="on"},d.action==="copy"?undefined:v);
          })}>
            <label>View name<input required maxlength="160" name="name" .value=${v.name}></label>
            <label><input name="default" type="checkbox" .checked=${v.default}> Default for this page</label>
            <button ?disabled=${stale} name="action" value="save">Save changes</button>
            <button ?disabled=${stale} name="action" value="copy">Duplicate</button>
            <button name="action" value="replace">Replace with current filters</button>
          </form>
          <button @click=${()=>ctx.run(async()=>{
            if(!confirm("Delete this saved view?"))return;
            await ctx.api("/views/"+v.id,"DELETE",undefined,v.revision);
            await refresh();
          })}>Delete view</button>
        </details>
      </div></li>`;
  }
  return html`<details class="live-views"><summary>My views · ${list.length}</summary>
    <div class="live-body">
      <small>Save dates and filters for this page across your devices. Data stays live.</small>
      <form class="row" @submit=${submit(ctx,async (d,f)=>{
        await save({name:d.name,selection:selection(period,d.policy),default:d.default==="on"});
        f.reset();
      })}>
        <label>View name<input required maxlength="160" name="name" placeholder="Monthly review"></label>
        <label>Period<select name="policy">
          <option value="fixed">Current dates</option>
          <option value="previousMonth">Last complete month (UTC)</option>
          <option value="previousQuarter">Last complete quarter (UTC)</option>
        </select></label>
        <label><input type="checkbox" name="default"> Default for this page</label>
        <button class="primary">Save view</button>
      </form>
      ${local?html`<button @click=${()=>ctx.run(()=>save({name:"Imported view",
        selection:selection(local,"fixed")}))}>Import this browser’s saved view</button>`:""}
      ${list.length?html`<ul>${list.map(row)}</ul>`:""}
    </div>
  </details>`;
}
