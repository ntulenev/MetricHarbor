import {html,table,date} from "./ui.js";
/** @import {Context,Item} from "./ui.js" */

/** Convert a stored design to the editor contract without touching user-supplied strings.
 * @param {any} value @returns {any}
 */
export function editorDesign(value) {
  if (Array.isArray(value)) return value.map(editorDesign);
  if (!value || typeof value!=="object") return value;
  if (Object.hasOwn(value,"Value") && Object.keys(value).length===1) return value.Value;
  return Object.fromEntries(Object.entries(value).map(([k,v])=>[k[0].toLowerCase()+k.slice(1),editorDesign(v)]));
}
/** @param {Item} design */
export function summary(design) {
  return design.pages.map((/** @type {Item} */ p)=>[p.name,
    p.sections.map((/** @type {Item} */ s)=>s.name).join(", "),
    p.sections.flatMap((/** @type {Item} */ s)=>s.widgets.map((/** @type {Item} */ w)=>
      w.title+" · "+w.type+" v"+w.metricVersion)).join(", ")]);
}
/** @param {Context} ctx @param {Item} board */
export function archive(ctx,board) {
  const name="draft/"+ctx.me.id+"/"+ctx.project.id+"/"+board.id;
  const enabled=ctx.me.id&&!ctx.me.demo&&!ctx.me.publicView;
  function local(){
    if(!enabled)return;
    try {
      const copy=JSON.parse(sessionStorage.getItem(name)||"null");
      if(copy?.design&&Array.isArray(copy.design.pages))return copy;
    } catch { /* Ignore incomplete browser state. */ }
  }
  /** @param {Item} [design] @param {number} [revision] */
  function remember(design,revision){
    if(!enabled)return;
    try {
      if(design)sessionStorage.setItem(name,JSON.stringify({design,revision}));
      else sessionStorage.removeItem(name);
    } catch { /* Download and explicit Save remain available without browser storage. */ }
  }
  /** @param {Item} candidate @param {string} title @param {()=>void} back */
  function review(candidate,title,back) {
    const headers=["Page","Sections","Widgets and metric versions"];
    ctx.show(html`<h1>Review dashboard recovery</h1>
      <section class="panel work-form">
        <h2>Current draft · r${board.revision}</h2>${table(headers,summary(board.design))}
        <h2>${title}</h2>${table(headers,summary(candidate))}
        <p>Saving creates a new revision. The publication stays live. Preview with current observations before publishing.</p>
        <div class="row"><button @click=${back}>Back</button>
        <button class="primary" @click=${()=>ctx.run(async()=>{
          await ctx.api("/dashboards/"+board.id+"/draft","PUT",candidate,board.revision);
          remember();ctx.guard(()=>true);ctx.refresh();
        })}>Restore as new draft</button>
        <button @click=${ctx.refresh}>Cancel</button></div>
      </section>`);
  }
  /** @param {number} [before] */
  async function list(before){
    const data=await ctx.api("/workspace/history/"+crypto.randomUUID(),"POST",{dashboard:board.id,before});
    const rows=/** @type {Item[]} */(data.items);
    const copy=local();
    const back=()=>ctx.run(()=>list(before));
    ctx.show(html`<h1>Publication history</h1>
      <div class="row"><button @click=${ctx.refresh}>Back to designer</button>
      ${copy?html`<button @click=${()=>review(copy.design,"Local copy from r"+copy.revision,back)}>Review local copy</button>
        <button @click=${()=>{if(confirm("Discard your browser copy?")){remember();back();}}}>Discard local copy</button>`:""}</div>
      <div class="panel">${table(["Revision","Published","Pages","Action"],rows.map(r=>{
        const design=editorDesign(r.design);
        return ["r"+r.revision,date(r.published),design.pages.map((/** @type {Item} */ p)=>p.name).join(", "),
          html`<button @click=${()=>review(design,"Publication r"+r.revision,back)}>Compare r${r.revision}</button>`];
      }))}</div>
      <div class="row">${before?html`<button @click=${()=>ctx.run(()=>list())}>Latest</button>`:""}
      ${rows.length===10?html`<button @click=${()=>ctx.run(()=>list(rows[9].revision))}>Older</button>`:""}</div>`);
  }
  return {local,list,remember};
}
