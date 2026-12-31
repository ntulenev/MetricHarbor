import {groupLabel,groupState} from "./series.js";
import {readingNumber} from "./calculations.js";
/** @import {Item} from "./ui.js" */

/** @param {string} dashboard @param {string} page @param {number} publication
 * @param {Item} period @param {string} [previous] */
export function captureQuery(dashboard,page,publication,period,previous){
  const search=new URLSearchParams({dashboard,page,publication:String(publication),
    from:period.from,to:period.to});
  if(previous)search.set("previous",previous);
  for(const [key,value] of Object.entries(period))
    if(key.startsWith("filter.")&&value)
      for(const item of Array.isArray(value)?value:[value])search.append(key,item);
  return search.toString();
}

/** @param {Item} edition */
export function revisionQuery(edition){
  const selection=edition.selection;
  /** @type {Item} */
  const period={from:selection.from,to:selection.to};
  for(const [key,value] of Object.entries({...selection.filters,...selection.anyOf}))
    period["filter."+key]=value;
  return captureQuery(edition.dashboard,edition.page,edition.publication,period,edition.id);
}

const widgetLimit=16;
const supported=new Set(["kpi","bar","line","stackedBar","heatmap","ring","labelBar","availability"]);

/** Mirror structural capture limits for guidance. Storage and access are checked by the server.
 * @param {Item} page */
export function captureProblems(page){
  const issues=[];
  let count=0;
  for(const section of page.sections){
    if(section.visibility==="records"||section.year!=null)
      issues.push((section.name||section.title||"Section")+" · "+
        (section.visibility==="records"?"record section":"planning year"));
    for(const widget of section.widgets){
      count++;
      const reasons=[];
      if(!supported.has(widget.type))reasons.push(widget.type==="dualAxis"?"dual axis":widget.type);
      if(widget.interval==="hour")reasons.push("hourly readings");
      if(widget.record)reasons.push("record details");
      if(widget.ranking)reasons.push("ranking");
      if(reasons.length)issues.push(widget.title+" · "+reasons.join(", "));
    }
  }
  if(!count)issues.push("No aggregate widgets on this page.");
  if(count>widgetLimit)issues.push(count+" widgets on this page. The limit is "+widgetLimit+".");
  return issues;
}

/** @param {Item} item */
export function reportTitle(item){
  return [item.dashboardName,item.title,item.viewName].filter(Boolean).join(" · ");
}

/** @param {Item} item */
export function reviewLabel(item){
  const action=item.status==="draft"?"Preview draft":"Open report";
  return [action,reportTitle(item),item.from+" to "+item.to+" (exclusive)",
    item.previous?"Correction":"",item.id.slice(0,8)].filter(Boolean).join(" · ");
}

/** Previously captured readings have no grouped flag. Infer only from observed categories.
 * @param {Item} reading */
export function hasGroups(reading){
  if(reading.data.points.some((/** @type {Item} */ p)=>p.group!=null))return true;
  return reading.grouped??null;
}

/** @param {boolean|null} grouped @param {Item} point */
export function reportGroup(grouped,point){
  if(grouped==null)return "Grouping unavailable";
  if(!grouped)return "All";
  if(point.group==="All")return JSON.stringify(point.group);
  return groupLabel(point.group);
}

/** @param {Item} point */
function pointKey(point){
  return JSON.stringify([point.date,point.group]);
}

/** Compare decimals before display rounding. Keep calendar rows even when both results are null.
 * @param {Item[]} before @param {Item[]} after */
export function changes(before,after){
  const current=new Map(after.map(p=>[pointKey(p),p]));
  /** @param {Item|undefined} left @param {Item|undefined} right */
  function compare(left,right){
    const was=left?.exactValue,now=right?.exactValue;
    const state=was==null?(now==null?"Unchanged":"Added"):
      now==null?"Missing":readingNumber({exactValue:was}).eq(now)?"Unchanged":"Changed";
    return {point:left??right,before:was,after:now,state};
  }
  const aligned=before.map(p=>{
    const key=pointKey(p);
    const comparison=compare(p,current.get(key));
    current.delete(key);
    return comparison;
  });
  for(const point of current.values())aligned.push(compare(undefined,point));
  if(current.size)aligned.sort((a,b)=>(a.point?.date||"").localeCompare(b.point?.date||""));
  return aligned;
}

/** @param {Item} edition @param {boolean} live @param {Item} [captured] */
export function reportRows(edition,live,captured=edition){
  /** @type {unknown[][]} */
  const rows=[["Source","Captured UTC","Edition","Page","Publication","Widget","Metric","Version",
    "From","Until exclusive","Time zone","Interval","Filters","Group","Period","Exact value","Unit",
    "Last delivery","Stale","Dashboard","Dashboard ID","Page ID","Team view","Widget ID","Metric ID",
    "Status","Previous edition","Published UTC","Original capture UTC","Capture incomplete",
    "Capture explanation","Selection from","Selection until exclusive","Selection filters","Page filters",
    "Widget filters","Group state","No matching filters","Result incomplete"]];
  const selection=edition.selection||{};
  const selected=JSON.stringify({...selection.filters,...selection.anyOf});
  for(const reading of edition.readings){
    const {title,data,widget,metric}=reading;
    const grouped=hasGroups(reading);
    const filters=JSON.stringify({...data.filters,...data.anyOf});
    const page=JSON.stringify({...data.pageFilters,...data.pageAnyOf});
    const local=JSON.stringify(data.localFilters||{});
    for(const point of data.points.length?data.points:[{}]){
      const group=grouped==null?"Unknown":groupState(grouped?"category":null,point.group);
      rows.push([live?"Live now":edition.status==="draft"?"Draft":"As reviewed",edition.capturedAt,
        edition.id,edition.title,edition.publication,title,data.metricKey,data.version,data.from,data.to,data.timeZone,
        data.interval,filters,point.group,point.date,point.exactValue,data.unit,data.lastImportedAt,data.stale,
        edition.dashboardName,edition.dashboard,edition.page,edition.viewName,widget,metric,edition.status,
        edition.previous,edition.publishedAt,captured.capturedAt,captured.incomplete,captured.reason,
        selection.from,selection.to,selected,page,local,group,data.emptyIntersection,edition.incomplete]);
    }
  }
  return rows;
}
