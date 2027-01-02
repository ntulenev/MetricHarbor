import {groupLabel,groupState} from "./series.js";
import {asList} from "./filter-values.js";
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
    period["filter."+key]=Array.isArray(value)?value:[value];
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

/** @param {Item} edition */
export function captureState(edition){
  if(edition.status==="withdrawn")return edition.publishedAt?
    {label:"Withdrawn publication",file:"withdrawn-publication"}:
    {label:"Withdrawn draft",file:"withdrawn-draft"};
  if(edition.status==="draft")return {label:"Draft",file:"draft"};
  return {label:"As reviewed",file:"reviewed"};
}

/** @param {Item} item */
export function selectionText(item){
  if(!item.selection)return "Selection unavailable";
  const labels=item.selectionLabels||{};
  return Object.entries({...item.selection.filters,...item.selection.anyOf})
    .map(([id,value])=>{
      const name=labels[id]||id;
      const duplicate=Object.values(labels).filter(n=>n===name).length>1;
      return name+(duplicate?" ("+id.slice(0,8)+")":"")+" = "+(Array.isArray(value)?value:[value]).map(groupLabel).join(" or ");
    }).join(" · ")||"All page values";
}

/** @param {Item} period @param {FormData} form @param {Map<string,string[]>} pending */
export function unapplied(period,form,pending){
  return form.get("from")!==period.from||form.get("to")!==period.to||
    [...pending].some(([key,values])=>JSON.stringify([...values].sort())!==JSON.stringify([...asList(period[key])].sort()));
}

/** Compare two full capture responses before exporting the displayed snapshot.
 * @param {Item} shown @param {Item} fresh */
export function sameCapture(shown,fresh){
  return ["id","dashboard","page","publication","revision","capturedAt","status","previous"]
    .every(key=>shown[key]===fresh[key]);
}

/** @param {Item} current @param {Item} original */
export function sameSource(current,original){
  /** @param {Item} s */
  const scope=s=>JSON.stringify([s.from,s.to,Object.entries({...s.filters,...s.anyOf}).sort()
    .map(([key,v])=>[key,[...(Array.isArray(v)?v:[v])].sort()])]);
  return current.originalAvailable===true&&current.previous===original.id&&original.status==="published"&&
    original.dashboard===current.dashboard&&original.page===current.page&&original.publication===current.publication&&
    Date.parse(original.capturedAt)<=Date.parse(current.capturedAt)&&scope(original.selection)===scope(current.selection);
}

/** Resolve short references across an authorized history, including original IDs.
 * @param {Item[]} items */
export function editionReferences(items){
  const ids=new Set(items.flatMap(item=>[item.id,item.previous]).filter(Boolean));
  const duplicates=new Set(),seen=new Set();
  for(const id of ids){
    const prefix=id.slice(0,8);
    if(seen.has(prefix))duplicates.add(prefix);
    seen.add(prefix);
  }
  /** @param {string} id */
  return id=>{
    const prefix=id.slice(0,8);
    if(!duplicates.has(prefix))return prefix;
    const suffix=id.slice(-4);
    return [...ids].some(other=>other!==id&&other.startsWith(prefix)&&other.endsWith(suffix))?
      id:prefix+"…"+suffix;
  };
}

/** @param {Item} item */
export function reviewLabel(item){
  const action=item.status==="draft"?"Preview draft":"Open report";
  return [action,reportTitle(item),item.from+" to "+item.to+" (exclusive)",
    item.previous?"Correction":"",selectionText(item),item.id].filter(Boolean).join(" · ");
}

/** Previously captured readings have no grouped flag. Infer only from observed categories.
 * @param {Item} reading */
export function hasGroups(reading){
  if(reading.data.points.some((/** @type {Item} */ p)=>p.group!=null))return true;
  return reading.grouped??null;
}

/** @param {boolean|null} grouped @param {Item} point */
export function reportGroup(grouped,point){
  if(point.gap)return "(Calendar gap)";
  if(grouped==null)return "Grouping unavailable";
  if(!grouped)return "All";
  if(point.group==="All")return JSON.stringify(point.group);
  return groupLabel(point.group);
}

/** @param {Item} point */
function pointKey(point){
  return JSON.stringify([point.date,!!point.gap,point.group]);
}

/** Compare decimals before display rounding. Keep calendar rows even when both results are null.
 * @param {Item[]} before @param {Item[]} after */
export function changes(before,after){
  // A filled bucket replaces its placeholder, regardless of the number of categories.
  const filled=new Set([...before,...after].filter(p=>!p.gap).map(p=>p.date));
  /** @param {Item} p */
  const keep=p=>!p.gap||!filled.has(p.date);
  const current=new Map(after.filter(keep).map(p=>[pointKey(p),p]));
  /** @param {Item|undefined} left @param {Item|undefined} right */
  function compare(left,right){
    const was=left?.exactValue,now=right?.exactValue;
    // An explicit null and an absent row both lack a measurement. Zero is a value.
    const state=was==null?(now==null?"Unchanged":"Added"):
      now==null?"Missing":readingNumber({exactValue:was}).eq(now)?"Unchanged":"Changed";
    const beforePartial=!!left?.missingSummand,afterPartial=!!right?.missingSummand;
    return {point:left??right,before:was,after:now,beforePartial,afterPartial,
      state:state==="Unchanged"&&beforePartial!==afterPartial?"Changed":state,
      beforeRate:left?.rate,afterRate:right?.rate};
  }
  const aligned=before.filter(keep).map(p=>{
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
    "Widget filters","Group state","No matching filters","Result incomplete",
    "Calculation","Aggregation","Group by","Whole months","Reporting weekdays","Excluded dates",
    "Previous from","Previous until exclusive","Previous exact value","Previous partial sum","Change","Relative percent","Percentage points",
    "Target direction","Target","Target met","Daily trend","Rate","Selection labels","Partial sum"]];
  const selection=edition.selection||{};
  const selected=JSON.stringify({...selection.filters,...selection.anyOf});
  for(const reading of edition.readings){
    const {title,data,widget,metric,calculation}=reading;
    const {analysis}=calculation||{};
    const previous=data.previous;
    const trend=data.sparkline?.map((/** @type {Item} */ p)=>[p.date,p.exactValue]);
    const mode=calculation?(analysis?.mode||(calculation.comparePrevious?"previous":"ordinary")):"Unknown";
    const grouped=hasGroups(reading);
    const filters=JSON.stringify({...data.filters,...data.anyOf});
    const page=JSON.stringify({...data.pageFilters,...data.pageAnyOf});
    const local=JSON.stringify(data.localFilters||{});
    for(const point of data.points.length?data.points:[{}]){
      const group=point.gap?"Calendar gap":grouped==null?"Unknown":groupState(grouped?"category":null,point.group);
      rows.push([live?"Live now":captureState(edition).label,edition.capturedAt,
        edition.id,edition.title,edition.publication,title,data.metricKey,data.version,data.from,data.to,data.timeZone,
        data.interval,filters,point.group,point.date,point.exactValue,data.unit,data.lastImportedAt,data.stale,
        edition.dashboardName,edition.dashboard,edition.page,edition.viewName,widget,metric,edition.status,
        edition.previous,edition.publishedAt,captured.capturedAt,captured.incomplete,captured.reason,
        selection.from,selection.to,selected,page,local,group,data.emptyIntersection,edition.incomplete,
        mode,calculation?.aggregation,calculation?.groupBy,calculation?.wholeMonths,
        analysis?.weekdays?.join(", "),analysis?.holidays?.join(", "),previous?.from,previous?.to,
        previous?.exactValue,previous?.missingSummand?"Yes":"",previous?.change,previous?.relativePercent,previous?.percentagePoints,
        data.goal?.direction,data.goal?.target,point.missingSummand?null:data.goalMet,JSON.stringify(trend),JSON.stringify(point.rate),
        JSON.stringify(edition.selectionLabels),point.missingSummand?"Yes":""]);
    }
  }
  return rows;
}
