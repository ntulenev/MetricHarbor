import {html,field} from "./ui.js";
import {download} from "./csv.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Context} ctx */
export function personal(ctx){
  const prefix="views/"+ctx.me.id+"/"+ctx.project.id+"/";
  const enabled=ctx.me.id&&!ctx.me.demo&&!ctx.me.publicView;
  /** @param {string} key @returns {Item|undefined} */
  function get(key){
    try { if(enabled)return JSON.parse(localStorage.getItem(prefix+key)||"null"); } catch {}
  }
  /** @param {string} key @param {Item|null} data */
  function put(key,data){
    if(!enabled)return;
    try{
      if(data)localStorage.setItem(prefix+key,JSON.stringify(data));
      else localStorage.removeItem(prefix+key);
    }catch{ctx.error(Error("Browser storage unavailable."));}
  }
  /** @param {string} id */
  const favorite=id=>!!get("favorite/"+id);
  /** @param {Item} board */
  function star(board){
    if(!enabled)return "";
    const key="favorite/"+board.id, saved=favorite(board.id);
    return html`<button aria-label=${"Favorite "+board.design.name} aria-pressed=${saved}
      @click=${()=>{put(key,saved?null:{saved:true});ctx.refresh();}}>
      ${saved?"★ Favorite":"☆ Favorite"}</button>`;
  }
  /** @param {string} page @param {Item} period @param {(p:Item)=>void} apply */
  function view(page,period,apply){
    if(!enabled||!page)return "";
    const key=ctx.id+"/"+page;
    const saved=get(key);
    return html`<div class="row saved-view">
      <button title="Keep this period and filters in this browser" @click=${()=>{
        put(key,period);apply(period);
      }}>${saved?"Update saved view":"Save view"}</button>
      ${saved?html`<button @click=${()=>apply(saved)}>Load saved view</button>
        <button @click=${()=>{put(key,null);apply(period);}}>Forget view</button>`:""}
      <small>Private to this browser profile</small></div>`;
  }
  return {star,favorite,view,get,put};
}

/** @param {Item[]} points @param {number} denominator */
export function compare(points,denominator){
  const total=points.reduce((sum,p)=>sum+Number(p.exactValue??p.value),0);
  return {total,ratio:denominator?total/denominator:null,delta:total-denominator};
}

/** @param {Context} ctx @param {Item} w @param {Item} m @param {Item} data @param {number} revision */
export function explain(ctx,w,m,data,revision){
  const filters=Object.entries(data.filters||{}).map(([k,v])=>k+" = "+String(v)).join(", ")||"All";
  const key="note/"+ctx.id+"/"+w.id+"/"+w.metricVersion;
  const store=personal(ctx);
  const note=store.get(key);
  const points=/** @type {Item[]} */ (data.points);
  const measure=m.name||w.title;
  const zone=m.schema?.timeZone||"UTC";
  const source=m.schema?.name;
  function csv(){
    download("metric-values.csv",[
      ["Project","Dashboard","Revision","Widget","Metric","Version","From","Until","Time zone","Filters",
        "Period","Group","Missing group","Unit","Exact value","Last delivery","Last change"],
      ...points.map(p=>[ctx.project.name,ctx.id,revision,w.title,measure,w.metricVersion,data.from,data.to,zone,filters,
        p.date||"Total",p.group,w.groupBy&&p.group==null?"Yes":"No",data.unit,p.exactValue??p.value,
        data.lastImportedAt,data.lastChangedAt])
    ]);
  }
  /** @param {SubmitEvent} e */
  function calculate(e){
    e.preventDefault();
    const form=/** @type {HTMLFormElement} */(e.currentTarget);
    const values=Object.fromEntries(new FormData(form));
    const {ratio,delta,total}=compare(points,Number(values.baseline));
    const threshold=Number(values.threshold);
    const out=form.querySelector("output");
    if(out)out.value="Sum "+total.toLocaleString()+" · Change "+delta.toLocaleString()+
      " · Ratio "+(ratio===null?"Undefined":ratio.toLocaleString())+
      (values.threshold?(total>=threshold?" · Threshold met":" · Below threshold"):"");
    store.put(key,{note:values.note,baseline:values.baseline,threshold:values.threshold});
  }
  return html`<button class="metric-info" aria-label=${"About "+w.title}
    @click=${(/** @type {MouseEvent} */ event)=>{
      const trigger=/** @type {HTMLButtonElement} */(event.currentTarget);
      const dialog=/** @type {HTMLDialogElement} */(trigger.nextElementSibling);
      dialog.showModal();
    }}>Details</button>
    <dialog class="explain" aria-label=${w.title}>
    <form method="dialog" class="row"><h2>${w.title}</h2><button>Close</button></form>
    <p>${measure} · v${w.metricVersion} · ${m.aggregation||w.interval} ${m.valueField||""} · ${data.unit}</p>
    <p>${m.description}</p>
    <p>${data.from} to ${data.to} exclusive · ${zone} · ${filters}</p>
    ${source?html`<p>Source · ${["admin","editor"].includes(ctx.project.role)?
      html`<a href=${"#"+ctx.project.id+"/datasets/"+m.schema.id}>${source}</a>
        · <a href=${"#"+ctx.project.id+"/health"}>Delivery health</a>`:source}</p>`:""}
    ${points.length?html`<button @click=${csv}>Download values</button>`:""}
    ${points.length&&m.aggregation==="sum"&&ctx.me.id&&!ctx.me.demo&&!ctx.me.publicView?html`
      <form class="work-form" @submit=${calculate}>
        <small>Compare the sum of all returned groups to a reference sum. Results are rounded for display.
          This note and reference are stored in this browser.</small>
        ${field("Reference sum","baseline",note?.baseline??"","number")}
        ${field("Threshold","threshold",note?.threshold??"","number",false)}
        ${field("Private note","note",note?.note||"","text",false)}
        <button>Compare and save</button><output aria-live="polite"></output>
      </form>`:""}
  </dialog>`;
}
