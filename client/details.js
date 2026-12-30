import {html,select} from "./ui.js";
import {groupLabel} from "./series.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Item} page @param {string} field */
function accepts(page,field){
  return page.sections.some((/** @type {Item} */ s)=>s.widgets.some(
    (/** @type {Item} */ w)=>w.filterField===field||w.filters?.includes(field)));
}

/** @param {Item[]} boards @param {Item} widget @param {Item[]} dimensions @param {string} current */
export function detailPicker(boards,widget,dimensions,current){
  if(widget.interval==="hour")return html`<small>Choose a daily or longer interval to link a detail page.</small>`;
  const group=dimensions.find(f=>f.key===widget.groupBy);
  const choices=[["","None"]];
  for(const board of boards)
    for(const page of board.design.pages)
      if(page.id!==current&&(!group||accepts(page,group.id)))
        choices.push([board.id+"/"+page.id,board.design.name+" / "+page.name]);
  const value=widget.detail?widget.detail.dashboard+"/"+widget.detail.page:"";
  if(value&&!choices.some(([key])=>key===value))choices.push([value,"Unavailable · choose another page"]);
  return html`${select("Detail page","detail",choices,value)}
    <small>Published pages${group?" with a linked "+group.name+" filter":""} receive the selected period.</small>`;
}

/** Keep only compatible bindings after fetching the destination's current publication.
 * @param {Item} page @param {Item} period */
export function linkedPeriod(page,period){
  return Object.fromEntries(Object.entries(period).filter(([key])=>
    !key.startsWith("filter.")||accepts(page,key.slice("filter.".length))));
}

/** @param {Item} data @param {Item} point @param {Item} metric @param {Item} widget */
export function selection(data,point,metric,widget){
  let {from,to}=data;
  if(point.date){
    const end=new Date(point.date);
    if(data.interval==="month")end.setUTCMonth(end.getUTCMonth()+1);
    else end.setUTCDate(end.getUTCDate()+(data.interval==="week"?7:1));
    const next=end.toISOString().slice(0,10);
    if(point.date>from)from=point.date;
    if(next<to)to=next;
  }
  /** @type {Item} */
  const period={from,to};
  for(const field of metric.schema.fields){
    if(data.anyOf&&Object.hasOwn(data.anyOf,field.key))period["filter."+field.id]=data.anyOf[field.key];
    if(Object.hasOwn(data.filters,field.key))period["filter."+field.id]=data.filters[field.key];
    if(field.key===widget.groupBy){
      if(!point.group)return null;
      period["filter."+field.id]=point.group;
    }
  }
  return period;
}

/** @param {Context} ctx @param {Item} widget @param {Item} metric @param {Item} data
 * @param {Item|undefined} point @param {AbortSignal} signal */
export function detailButton(ctx,widget,metric,data,point,signal){
  if(!point||(!widget.detail&&!widget.record)||(ctx.page!=="overview"&&!(ctx.me.preview&&widget.record)))return "";
  const period=selection(data,point,metric,widget);
  if(!period)return html`<small>Missing group cannot be linked</small>`;
  if(widget.record)return html`<button class="open-detail" @click=${()=>{
    if(!signal.aborted)ctx.openRecords?.(widget.record,period);
  }}>View records</button>`;
  const target=widget.detail;
  const name=widget.groupBy?" for "+groupLabel(point.group):"";
  return html`<button class="open-detail" aria-label=${"Open details"+name}
    @click=${()=>{
      if(signal.aborted)return;
      const pin={widget:widget.id,date:point.date,group:point.group};
      history.replaceState({...history.state,pin},"",location.href);
      const group=metric.schema.fields.find((/** @type {Item} */ f)=>f.key===widget.groupBy);
      history.pushState({reloadPeriod:period,detail:true,requiredField:group?.id},"",
        "#"+ctx.project.id+"/overview/"+target.dashboard+"/"+target.page);
      (ctx.navigate??ctx.refresh)();
    }}>Details →</button>`;
}
