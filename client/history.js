import {eventCaption} from "./event-range.js";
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
export function validDraft(design) {
  return typeof design?.name==="string"&&Array.isArray(design.pages)&&
    design.pages.some((/** @type {Item} */ p)=>p?.id===design.start)&&
    design.pages.every((/** @type {Item} */ p)=>typeof p?.id==="string"&&typeof p.name==="string"&&
      Array.isArray(p.sections)&&p.sections.every((/** @type {Item} */ s)=>
        typeof s?.name==="string"&&Array.isArray(s.widgets)&&s.widgets.every((/** @type {Item} */ w)=>
          typeof w?.id==="string"&&typeof w.title==="string"&&typeof w.metricId==="string"&&
          Number.isInteger(w.metricVersion)&&(w.type==="dualAxis")===(w.rightAxis!=null)&&
          (!w.rightAxis||typeof w.rightAxis.id==="string"&&typeof w.rightAxis.metricId==="string"&&
            Number.isInteger(w.rightAxis.metricVersion))&&
          ["kpi","bar","line","stackedBar","heatmap","dualAxis","table","ring","shareBar","availability","quarterBar","labelBar"].includes(w.type)&&
          [w.layout?.x,w.layout?.y,w.layout?.width,w.layout?.height].every(Number.isInteger))));
}

/** @param {Item} design */
export function summary(design) {
  const rows=[["Dashboard",design.name,design.start,design.from+" – "+design.to]];
  for(const [i,p] of design.pages.entries()){
    rows.push(["Page "+(i+1),p.name,p.id,[p.id===design.start?"Start page":"",p.compact?"Compact":"",p.subtitle,p.tables,p.syncFilters?"Shared filters":""].filter(Boolean).join(" · ")]);
    for(const [j,s] of p.sections.entries()){
      rows.push(["Section "+(j+1),s.name,s.id,[s.visibility,s.year,s.panel?.title,s.panel?.mode,s.panel?.totals?"Totals":"",s.panel?.help,s.panel?.defaultTab].filter(Boolean).join(" · ")]);
      for(const [index,b] of (s.blocks||[]).entries()){
        rows.push(["Content",b.kind,s.id+"/content/"+(index+1),
          [b.placement,b.public?"Public if shared":"Members",b.text,b.dashboard,b.documentation]
            .filter(Boolean).join(" · ")]);
      }
      for(const w of s.widgets){
        const l=w.layout;
        rows.push(["Widget",w.title,w.id,[
          w.type+" · metric "+w.metricId+" v"+w.metricVersion+
            (w.rightAxis?" · right "+w.rightAxis.metricId+" v"+w.rightAxis.metricVersion:""),
          ...[w.tab,w.caption,w.featured?"Featured":"",w.record,...(w.columns||[]),...(w.filters||[])].filter(Boolean),
          ...(w.comparePrevious?["Compare with previous period"]:[]),
          ...(w.showGoal?["Show target"]:[]),
          w.interval+" · "+(w.from?w.from+" – "+w.to:"Page period"),
          "Group "+(w.groupBy||"none"),"Page field "+(w.filterField||"none"),
          "Local "+(w.localField?w.localField+" = "+JSON.stringify(w.localValue):"none"),
          "Position "+l.x+", "+l.y+" · "+l.width+" × "+l.height,w.color||"Default color"
        ].join(" | ")]);
        for(const [index,event] of (w.annotations||[]).entries()){
          rows.push(["Chart event",eventCaption(event),w.id+"/events/"+(index+1),
            (event.public?"Public if shared":"Members")+" · "+event.text]);
        }
      }
    }
  }
  return rows;
}

/** @param {Item} current @param {Item} candidate */
export function differences(current,candidate){
  /** @param {Item} d */
  const indexed=d=>new Map(summary(d).map(([type,title,id,value],i)=>
    [type==="Dashboard"?"Dashboard":id,[i+1,type,title,id,value].join(" · ")]));
  const left=indexed(current),right=indexed(candidate);
  return [...new Set([...left.keys(),...right.keys()])].filter(id=>left.get(id)!==right.get(id))
    .map(id=>[left.get(id)??"Added",right.get(id)??"Removed"]);
}
/** @param {Context} ctx @param {Item} board */
export function archive(ctx,board) {
  const name="draft/"+ctx.me.id+"/"+ctx.project.id+"/"+board.id;
  const enabled=ctx.me.id&&!ctx.me.demo&&!ctx.me.publicView;
  function local(){
    if(!enabled)return;
    try {
      const copy=JSON.parse(sessionStorage.getItem(name)||"null");
      if(Number.isInteger(copy?.revision)&&validDraft(copy?.design))return copy;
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
  function review(candidate,title,back,stale=false) {
    const headers=["Level","Title","Identifier","Details and audience"];
    const changes=differences(board.design,candidate);
    ctx.show(html`<h1>Review dashboard recovery</h1>
      <section class="panel work-form">
        <h2>Changes</h2>
        ${stale?html`<p role="alert">This copy predates the current draft. Review newer changes before saving.</p>`:""}
        ${changes.length?table(["Current","Proposed"],changes):"No changes"}
        <h2>Current draft · r${board.revision}</h2>${table(headers,summary(board.design))}
        <h2>${title}</h2>${table(headers,summary(candidate))}
        <p>Saving creates a new revision. The publication stays live. Preview with current observations before publishing.</p>
        <div class="row"><button @click=${back}>Back</button>
        <button class="primary" @click=${()=>ctx.run(async()=>{
          if(stale&&!confirm("Replace newer draft changes with this older local copy?"))return;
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
      ${copy?html`<button @click=${()=>review(copy.design,"Local copy from r"+copy.revision,back,copy.revision!==board.revision)}>Review local copy</button>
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
