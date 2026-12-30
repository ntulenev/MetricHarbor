import {comparisonDetails} from "./period-comparison.js";
import {goalSummary,pointGoal} from "./goals.js";
import {Decimal} from "decimal.js";
import {html,field,select,all,date} from "./ui.js";
import {download} from "./csv.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Context} ctx */
export function personal(ctx){
  const prefix="views/"+ctx.me.id+"/"+ctx.project.id+"/";
  const enabled=ctx.me.id&&!ctx.me.demo&&!ctx.me.publicView&&!ctx.me.preview;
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
  /** @param {Item} board @param {()=>void} redraw */
  function star(board,redraw){
    if(!enabled)return "";
    const key="favorite/"+board.id, saved=favorite(board.id);
    return html`<button class="favorite-toggle" title=${saved?"Remove from Favorites":"Add to Favorites"}
      aria-label=${"Favorite "+board.design.name} aria-pressed=${saved}
      @click=${()=>{put(key,saved?null:{saved:true});redraw();}}>
      <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill=${saved?"currentColor":"none"}
        stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">
        <path d="m12 2 3.1 6.4 7 1-5.1 5 1.2 7.1L12 18l-6.2 3.5L7 14.4l-5.1-5 7-1Z"/>
      </svg>${saved?"Favorited":"Favorite"}</button>`;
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
  return {enabled,star,favorite,view,get,put};
}

const Exact=Decimal.clone({precision:60});

/** @param {Item[]} points */
function sum(points){
  const values=points.map(p=>p.exactValue??p.value).filter(v=>v!=null);
  return values.length ? values.reduce((n,x)=>n.plus(x),new Exact(0)) : null;
}

/** @param {Item[]} points @param {number|string|Item[]} denominator @param {string} [threshold] */
export function compare(points,denominator,threshold){
  const value=sum(points);
  const base=Array.isArray(denominator)?sum(denominator):new Exact(denominator);
  const quotient=value&&base&&!base.isZero()?value.div(base):null;
  return {total:value?.toFixed()??null,ratio:quotient?.toDecimalPlaces(12).toFixed()??null,
    percent:quotient?.times(100).toFixed(2)??null,
    delta:value&&base?value.minus(base).toFixed():null,
    met:value&&threshold?value.gte(threshold):null};
}

/** @param {Item} data */
export function constraints(data){
  /** @param {Item} values */
  const label=values=>Object.entries(values||{}).map(([k,v])=>k+" = "+JSON.stringify(v)).join(", ")||"All";
  return "Page · "+label({...data.pageFilters,...data.pageAnyOf})+" | Widget · "+label(data.localFilters)+
    " | Result · "+(data.emptyIntersection?"No intersection":label({...data.filters,...data.anyOf}));
}

/** @param {Context} ctx @param {Item} w @param {Item} m @param {Item} data @param {number} revision @param {Item[]} metrics */
export function explain(ctx,w,m,data,revision,metrics){
  const filters=constraints(data);
  const candidates=metrics.filter(x=>x.aggregation==="sum"&&x.unit===data.unit&&x.schema?.timeZone===m.schema?.timeZone);
  const key="note/"+ctx.id+"/"+w.id+"/"+w.metricVersion;
  const store=personal(ctx);
  const note=store.get(key);
  const points=/** @type {Item[]} */ (data.points);
  const measure=m.name||w.title;
  const zone=m.schema?.timeZone||"UTC";
  const source=m.schema?.name;
  /** @param {Item} previous */
  function previousColumns(previous){
    return previous?[previous.from,previous.to,previous.exactValue,previous.change,
      previous.percentagePoints?"pp":data.unit,previous.relativePercent]:[];
  }
  function csv(){
    download("metric-values.csv",[
      ["Project","Dashboard","Revision","Widget","Metric","Version","From","Until","Time zone","Filters","Page filters","Local filters","Effective filters","Conflict",
        "Period","Group","Missing group","Unit","Exact value","Last delivery","Last change",...(data.goal?["Direction","Target","Target status","Actual − target"]:[]),
        ...(data.previous||points[0]?.previous?["Previous from","Previous until","Previous value","Change","Change unit","Relative percent"]:[]),
        ...(points[0]?.rate?["Numerator","Denominator","Excluded pairs"]:[])],
      ...points.map(p=>[ctx.project.name,ctx.id,revision,w.title,measure,w.metricVersion,data.from,data.to,zone,filters,
        JSON.stringify({...data.pageFilters,...data.pageAnyOf}),JSON.stringify(data.localFilters||{}),
        JSON.stringify({...data.filters,...data.anyOf}),data.emptyIntersection,
        p.date||"Total",p.group,w.groupBy&&p.group==null?"Yes":"No",data.unit,p.exactValue??p.value,
        data.lastImportedAt,data.lastChangedAt,...(data.goal?[data.goal.direction,data.goal.target,...pointGoal(data.goal,p.exactValue,data.unit).slice(1)]:[]),
        ...previousColumns(p.previous??data.previous),
        ...(p.rate?[p.rate.numerator,p.rate.denominator,p.rate.excluded]:[])])
    ]);
  }
  /** @type {AbortController|undefined} */
  let pending;
  /** @param {Event} event */
  function invalidate(event){
    pending?.abort();
    pending=undefined;
    const element=/** @type {HTMLElement} */(event.currentTarget);
    const output=element.querySelector("output");
    if(output)output.value="";
  }
  /** @param {SubmitEvent} e */
  function calculate(e){
    e.preventDefault();
    const form=/** @type {HTMLFormElement} */(e.currentTarget);
    invalidate(e);
    const dialog=form.closest("dialog");
    const request=new AbortController();
    pending=request;
    const signal=AbortSignal.any([ctx.signal,request.signal]);
    const current=()=>!signal.aborted&&pending===request&&dialog?.open&&form.isConnected;
    const values=Object.fromEntries(new FormData(form));
    const out=form.querySelector("output");
    if(!out)return;
    const selected=candidates.find(x=>x.id+"/"+x.version===values.reference);
    if(values.reference&&!selected){out.value="Choose a compatible reference.";return;}
    out.value="Calculating…";
    ctx.run(async()=>{
      try{
        let base=String(values.baseline);
        if(!selected&&!base)throw Error("Choose a metric or enter a reference sum.");
        if(selected){
          const q=new URLSearchParams({from:data.from,to:data.to,version:selected.version,interval:"total"});
          const filter=String(values.dimension||"").trim();
          if(filter){
            const pos=filter.indexOf("=");
            if(pos<1)throw Error("Enter a field=value filter.");
            q.set("filter."+filter.slice(0,pos),filter.slice(pos+1));
          }
          const reference=await ctx.api("/metrics/"+selected.key+"/values?"+q,"GET",undefined,undefined,signal);
          if(!current())return;
          if(reference.unit!==data.unit)throw Error("Choose a reference with matching units.");
          base=reference.points;
        }
        if(!current())return;
        const {ratio,percent,delta,total,met}=compare(points,base,String(values.threshold));
        out.value=total===null?"No observed values":"Sum "+total+" · Change "+(delta??"Undefined")+
          " · Ratio "+(ratio===null?"Undefined":ratio+" ("+percent+"%)")+
          (met===null?"":met?" · Threshold met":" · Below threshold")+
          " · "+data.unit+" · Reference "+(selected?selected.name+" · "+(values.dimension||"All groups"):"Manual");
        store.put(key,values);
      }catch(error){
        if(!current())return;
        out.value="Cannot compare";
        throw error;
      }finally{
        if(pending===request)pending=undefined;
      }
    });
  }
  return html`<button class="metric-info" type="button" aria-haspopup="dialog"
    aria-label=${"About "+w.title} title=${"About "+w.title}
    @click=${(/** @type {MouseEvent} */ event)=>{
      const trigger=/** @type {HTMLButtonElement} */(event.currentTarget);
      const dialog=/** @type {HTMLDialogElement} */(trigger.nextElementSibling);
      dialog.showModal();
      const list=dialog.querySelector('select[name="reference"]');
      if(list instanceof HTMLSelectElement&&!ctx.me.preview&&!list.dataset.loaded){
        list.dataset.loaded="pending";
        ctx.run(async()=>{
          try{
            const catalog=await all(ctx.api,"/metrics");
            if(ctx.signal.aborted||!list.isConnected)return;
            for(const x of catalog){
              if(x.aggregation!=="sum"||x.unit!==data.unit||x.schema?.timeZone!==m.schema?.timeZone||
                candidates.some(c=>c.id===x.id&&c.version===x.version))continue;
              candidates.push(x);
              const value=x.id+"/"+x.version;
              list.add(new Option(x.name+" v"+x.version+" · "+x.unit,value));
              if(!list.value&&value===note?.reference)list.value=value;
            }
            list.dataset.loaded="yes";
          }catch(error){delete list.dataset.loaded;throw error;}
        });
      }
    }}>
      <svg class="info-symbol" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"
        fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round">
        <circle cx="12" cy="12" r="9.5"/>
        <path d="M12 11.5v5"/>
        <circle cx="12" cy="7.75" r="1.2" stroke="none" fill="currentColor"/>
      </svg><span>Details</span>
    </button>
    <dialog @close=${invalidate} class="explain" aria-label=${w.title}>
    <form method="dialog" class="row"><h2>${w.title}</h2><button>Close</button></form>
    <p>${measure} · v${w.metricVersion} · ${m.aggregation||w.interval} ${m.valueField||""} · ${data.unit}</p>
    <p>Last delivery ${date(data.lastImportedAt)}${data.lastChangedAt&&data.lastChangedAt!==data.lastImportedAt?
      " · Edited "+date(data.lastChangedAt):""}</p>
    ${data.goal?html`<p>${goalSummary(data)}${w.type==="kpi"&&data.goalMet!=null?
      " · Exact reading "+points[0].exactValue+" "+data.unit:""}</p>`:""}
    ${m.aggregation==="ratioOfSums"?html`<p>Percentage of matched sums.
      ${m.denominatorField?m.valueField+" / "+m.denominatorField+" × 100":""}
      Incomplete pairs are excluded. A zero denominator has no rate.</p>`:""}
    ${comparisonDetails(data)}
    <p>${m.description}</p>
    <p>${data.from} to ${data.to} exclusive · ${zone} · ${filters}</p>
    ${source?html`<p>Source · ${["admin","editor"].includes(ctx.project.role)?
      html`<a href=${"#"+ctx.project.id+"/datasets/"+m.schema.id}>${source}</a>
        · <a href=${"#"+ctx.project.id+"/health"}>Delivery health</a>`:source}</p>`:""}
    ${points.length?html`<button @click=${csv}>Download values</button>`:""}
    ${points.length&&m.aggregation==="sum"&&ctx.me.id&&!ctx.me.demo&&!ctx.me.publicView?html`
      <form class="work-form" @input=${invalidate} @submit=${calculate}>
        <small>Compare the sum of all returned groups to a reference sum. Results are rounded for display.
          This note and reference are stored in this browser.</small>
        ${select("Compare with","reference",[["","Manual reference"],...candidates.map(x=>
          [x.id+"/"+x.version,x.name+" v"+x.version+" · "+x.unit])],note?.reference)}
        ${field("Reference sum","baseline",note?.baseline??"","number",false)}
        ${field("Reference metric filter · field=value","dimension",note?.dimension||"","text",false)}
        ${field("Threshold","threshold",note?.threshold??"","number",false)}
        ${field("Private note","note",note?.note||"","text",false)}
        <button>Compare and save</button><output aria-live="polite"></output>
      </form>`:""}
  </dialog>`;
}
