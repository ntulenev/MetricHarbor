import {html,field,select,heading,date,icon} from "./ui.js";
import {projectPath} from "./routes.js";
import {selectionText} from "./edition-data.js";
import {openReports} from "./reports.js";
import {canFollow} from "./decision-data.js";
import {followUps} from "./decisions.js";
import "./report-library.css";
/** @import {Context,Item} from "./ui.js" */

const size=20;
const identifier=/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

/** @param {Item} item */
function description(item){
  return selectionText({selection:{anyOf:item.filters},selectionLabels:item.selectionLabels});
}
/** @param {Context} ctx */
export async function library(ctx){
  const root=projectPath(ctx.project.slug,"overview/reports");
  const editor=["admin","editor"].includes(ctx.project.role);
  const title=heading("Reports",html`
    ${canFollow(ctx.project,ctx.me)?html`<button class="follow-open" @click=${()=>followUps(ctx)}>Follow-ups</button>`:""}
    <a href=${projectPath(ctx.project.slug,"overview/report-updates")}>Report updates</a>`);
  const saved=history.state?.library;
  const state=saved?.project===ctx.project.id&&saved.user===ctx.me.id?saved:null;
  /** @type {Item} */
  let filters=state?.filters||{};
  let cursor=state?.cursor||0;
  let inventory=state?.inventory;
  let advanced=!!state?.advanced;
  let pending=new AbortController();
  ctx.signal.addEventListener("abort",()=>pending.abort(),{once:true});

  /** @param {string} [focus] */
  function remember(focus){
    history.replaceState({...history.state,library:{user:ctx.me.id,project:ctx.project.id,
      filters,cursor,inventory,advanced,focus,scroll:window.scrollY}},"");
  }
  /** @param {string} id @param {Item} [item] */
  async function open(id,item){
    const back=()=>{
      if(history.state?.fromLibrary)history.back();
      else{ctx.replace?.(root);void load();}
    };
    const parts=id.split("~");
    const pageHistory=parts.length===3&&parts[0]==="history"&&parts.slice(1).every(key=>identifier.test(key));
    if(pageHistory){
      ctx.show(html`${title}<p role="status">Opening page history…</p>`);
      item={dashboard:parts[1],page:parts[2]};
    }else if(item){
      remember(id);
      history.pushState({fromLibrary:true},"",root+"/"+id);
    }else{
      ctx.show(html`${title}<p role="status">Opening report…</p>`);
      try{
        if(!identifier.test(id))throw {status:404};
        item=await ctx.api("/editions/"+id,"GET",undefined,undefined,ctx.signal);
      }catch(error){
        const gone=[401,403,404].includes(/** @type {Item} */(error).status);
        ctx.show(html`${title}<section class="panel" role="alert">
          <h2>${gone?"Report unavailable":"Could not open this report"}</h2>
          ${gone?html`<p>The edition may have expired, been withdrawn or become unavailable to your account.</p>`:
            html`<button @click=${()=>open(id)}>Retry</button>`}
          <button @click=${back}>Back to reports</button></section>`);
        return;
      }
    }
    if(!item||ctx.signal.aborted)return;
    const historyPath=root+"/history~"+item.dashboard+"~"+item.page;
    await openReports(ctx,item.dashboard,item.page,item.id,undefined,undefined,{
      retained:item.readings?item:undefined,closed:back,
      viewed:key=>ctx.replace?.(key?root+"/"+key:historyPath)
    });
  }
  /** @param {boolean} [restore] @param {boolean} [restarted] @returns {Promise<void>} */
  async function load(restore=false,restarted=false){
    pending.abort();
    pending=new AbortController();
    const {signal}=pending;
    const params=new URLSearchParams({...filters,cursor:String(cursor),limit:String(size)});
    ctx.show(html`${title}<p role="status">Finding reports…</p>`);
    let result;
    try{result=await ctx.api("/editions/catalog?"+params,"GET",undefined,undefined,signal);}
    catch(error){
      if(signal.aborted)return;
      if([401,403,404].includes(/** @type {Item} */(error).status))return ctx.error(error);
      ctx.show(html`${title}<p role="alert">Could not load reports.</p>
        <button @click=${()=>load()}>Retry</button><button @click=${reset}>Clear filters</button>`);
      return;
    }
    if(signal.aborted)return;
    const changed=!!inventory&&inventory!==result.inventory;
    inventory=result.inventory;
    if(cursor&&(changed||cursor>=result.total)){
      cursor=0;
      remember();
      return load(false,true);
    }
    /** @type {Item[]} */
    const sources=result.sources;
    const boards=new Map();
    for(const source of sources)if(!boards.has(source.dashboard))boards.set(source.dashboard,source.dashboardName);
    /** @param {string} key @param {string} all @param {string[][]} options */
    const choices=(key,all,options)=>[["",all],...options,...(filters[key]&&!options.some(o=>o[0]===filters[key])?
      [[filters[key],"Unavailable selection"]]:[])];
    const pages=document.createElement("select");
    pages.name="page";
    pages.setAttribute("aria-label","Page");
    /** @param {string} board @param {string} [selected] */
    function update(board,selected){
      pages.disabled=!board;
      const options=sources.filter(s=>s.dashboard===board).map(s=>[s.page,s.title]);
      pages.replaceChildren(...(selected?choices("page","All pages",options):[["","All pages"],...options]).map(([v,label])=>new Option(label,v)));
      pages.value=selected||"";
    }
    update(filters.dashboard,filters.page);
    /** @param {SubmitEvent} event */
    function search(event){
      event.preventDefault();
      const form=/** @type {HTMLFormElement} */(event.currentTarget);
      const fields=Object.fromEntries([...new FormData(form)].filter(([,v])=>v));
      const end=/** @type {HTMLInputElement} */(form.elements.namedItem("to"));
      if(fields.from&&fields.to&&fields.from>=fields.to){
        end.setCustomValidity("Until must be later than From.");
        end.reportValidity();
        return;
      }
      filters=fields;
      inventory=undefined;
      advanced=!!form.querySelector("details")?.open;
      move(0);
    }
    /** @param {number} offset */
    function move(offset){cursor=offset;remember();void load();}
    const count=result.total;
    ctx.show(html`<div class="report-library">${title}
      <form class="panel" @submit=${search} @input=${(/** @type {Event} */ event)=>{
        const form=/** @type {HTMLFormElement} */(event.currentTarget);
        /** @type {HTMLInputElement|null} */(form.querySelector('input[name="to"]'))?.setCustomValidity("");
        const control=/** @type {HTMLInputElement} */(event.target);
        if(control.name==="dashboard")update(control.value);
      }}>
        <div class="library-search">
          <label>Find a report<input type="search" name="q" maxlength="256" .value=${filters.q||""}
            placeholder="Page, dashboard, filter, view or ID"></label>
          ${field("From","from",filters.from,"date",false)}
          ${field("Until (exclusive)","to",filters.to,"date",false)}
          <button class="primary">Search</button>
          <button type="button" @click=${reset}>Reset</button>
        </div>
        <details ?open=${advanced} @toggle=${(/** @type {Event} */ e)=>{
          advanced=/** @type {HTMLDetailsElement} */(e.currentTarget).open;
        }}>
          <summary>More filters${Object.keys(filters).some(k=>!["q","from","to","order"].includes(k))?" · Applied":""}</summary>
          <div class="library-options">
            ${select("Dashboard","dashboard",choices("dashboard","All dashboards",[...boards]),filters.dashboard)}
            <label>Page${pages}</label>
            ${select("Team view","view",choices("view","All views",result.views.map((/** @type {string} */ name)=>[name,name])),filters.view)}
            ${select("Completeness","incomplete",[["","All reports"],["false","Complete"],["true","Incomplete"]],filters.incomplete)}
            ${select("Edition","correction",[["","All editions"],["false","Original"],["true","Correction"]],filters.correction)}
            ${editor?select("Status","status",[["","All statuses"],["published","Published"],["draft","Draft"],["withdrawn","Withdrawn"]],filters.status):""}
            ${select("Order","order",[["","Newest capture"],["oldest","Oldest capture"],["period","Latest period"]],filters.order)}
          </div>
          <button class="primary">Apply filters</button>
        </details>
      </form>
      ${restarted||changed?html`<p role="status">Reports changed. Showing the first page with your current filters.</p>`:""}
      <div class="library-total"><h2 tabindex="-1" role="status">${count} ${count===1?"report":"reports"}</h2>
        <small>${filters.order==="period"?"Latest period":filters.order==="oldest"?"Oldest capture":"Newest capture"} first</small></div>
      ${count?html`<ul class="library-list panel">${result.items.map((/** @type {Item} */ item)=>html`
        <li><div><small>${item.dashboardName}${item.viewName?" · "+item.viewName:""}</small>
          <a data-report=${item.id}
            aria-label=${[item.title,item.from,description(item),item.status,item.useFullId?item.id:item.id.slice(0,8)].join(" · ")}
            href=${root+"/"+item.id} @click=${(/** @type {MouseEvent} */ e)=>{
            if(e.button||e.ctrlKey||e.shiftKey||e.altKey||e.metaKey)return;
            e.preventDefault();void open(item.id,item);
          }}>${item.title} ${icon("chevron-right")}</a>
          <small class="library-selection">${description(item)}</small></div>
          <div><small>Reporting period</small>${item.from} – ${item.to} (exclusive)</div>
          <div><small title=${item.id}>Captured · ${item.useFullId?item.id:item.id.slice(0,8)}</small>${date(item.capturedAt)}</div>
          <div class="library-badges">
            ${editor?html`<span>${item.status}</span>`:""}
            ${item.previous?html`<span>Correction</span>`:""}
            ${item.incomplete?html`<span class="library-caution">Incomplete</span>`:html`<span>Complete</span>`}
          </div></li>`)}</ul>`:
        html`<p class="panel">${Object.keys(filters).length?"No reports match these filters. Try another period or reset your search.":
          editor?"Open Report editions on a published dashboard page to capture the first report.":"Published reports will appear here."}</p>`}
      ${cursor||result.nextCursor!=null?html`<div class="row">
        <button ?disabled=${!cursor} @click=${()=>move(cursor-size)}>Previous</button>
        <span>${cursor+1}–${cursor+result.items.length} of ${count}</span>
        <button ?disabled=${result.nextCursor==null} @click=${()=>move(result.nextCursor)}>Next</button></div>`:""}
    </div>`);
    const headingNode=document.querySelector(".library-total h2");
    if(restore&&state?.focus){
      const links=Array.from(document.querySelectorAll("a[data-report]"));
      const target=links.find(link=>link.getAttribute("data-report")===state.focus);
      /** @type {HTMLElement|null} */(target||headingNode)?.focus({preventScroll:true});
      if(target)window.scrollTo(0,state.scroll);
    }else if(!restore)/** @type {HTMLElement|null} */(headingNode)?.focus();
  }
  function reset(){filters={};advanced=false;cursor=0;inventory=undefined;remember();void load();}
  if(ctx.sub)await open(ctx.sub);
  else await load(true);
}
