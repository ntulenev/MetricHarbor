import {analysisLabels} from "./time-analysis.js";
import {describe} from "./filter-values.js";
import {inclusive} from "./report-period.js";
/** @import {Item} from "./ui.js" */

/** @param {Item} widget @param {Item} field */
function applies(widget,field){
  return field.ids.some((/** @type {string} */ id)=>widget.filterField===id||widget.filters?.includes(id));
}

/** @param {Item[]} widgets @param {Map<string,Item>} bindings */
export function coverage(widgets,bindings,all=false){
  return [...bindings.values()].map(field=>({
    label:field.label, linked:widgets.filter(w=>applies(w,field)).length,total:widgets.length,
    ...(all?{missing:widgets.filter(w=>!applies(w,field)).map(w=>w.title)}:{}),
  })).filter(f=>all||f.linked<f.total);
}

/** @param {Item} widget @param {Map<string,Item>} bindings @param {Item} period */
export function scopeLabels(widget,bindings,period){
  const labels=analysisLabels(widget.analysis);
  if(widget.from)labels.push("Fixed · "+widget.from+" – "+inclusive(widget.to));
  if(widget.wholeMonths){
    const from=widget.from||period.from, to=widget.to||period.to;
    const end=inclusive(to).slice(0,7);
    labels.push("Full months · "+from.slice(0,7)+(from.slice(0,7)===end?"":" – "+end));
  }
  for(const [id,field] of bindings){
    const value=period["filter."+id];
    if(value)labels.push(applies(widget,field)?field.label+" · "+describe(value):field.label+" · Unfiltered");
  }
  return labels;
}

/** @param {Item} data */
export function emptyReason(data){
  if(data.emptyIntersection)return "Page and widget filters conflict";
  if(data.anyOf||Object.keys(data.filters||{}).length)return "No observations match these filters";
  return data.lastImportedAt?"No observations in this period":"No observations reported";
}

/** @param {Item} data @param {Item} widget */
export function emptyMessage(data,widget){
  const reason=data.points?.length?"No numeric values in this period":emptyReason(data);
  if(widget.emptyDisplay==="compact")return "No data";
  if(widget.emptyDisplay!=="guidance")return reason;
  if(data.emptyIntersection||data.anyOf||Object.keys(data.filters||{}).length)
    return reason+". Check linked filters and the widget filters in Info.";
  if(!data.lastImportedAt)return reason+". Check the latest delivery with the metric owner.";
  return reason+(widget.from?". Check the fixed dates in Info.":". Try a wider date range.");
}
