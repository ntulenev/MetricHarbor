import {monthWindow} from "./report-period.js";
import {groupLabel,format} from "./series.js";
import {isAdditive,readingNumber} from "./calculations.js";
/** @import {Item} from "./ui.js" */

/** Default to the most recent 30 calendar days with the last observation in scope.
 * @param {string|undefined} last @param {string} zone @param {Date} [now] */
export function samplePeriod(last,zone,now=new Date()){
  const end=last?new Date(last):now;
  const {to}=monthWindow(0,zone,Number.isFinite(end.getTime())?end:now);
  const from=new Date(to);
  from.setUTCDate(from.getUTCDate()-30);
  return {from:from.toISOString().slice(0,10),to};
}

/** @param {Record<string,string>} values @param {FormDataEntryValue[]} dimensions */
export function draftQuery(values,dimensions){
  const {from,to,breakdown}=values;
  if(!from||!to||from>=to)throw Error("Choose a start date before the exclusive end date.");
  const query=new URLSearchParams({from,to});
  if(values.previewFilter){
    if(!dimensions.includes(values.previewFilter))throw Error("Choose an enabled filter dimension.");
    if(!values.previewValue)throw Error("Enter a value for the preview filter.");
    query.set("filter."+values.previewFilter,values.previewValue);
  }
  if(breakdown){
    if(!dimensions.includes(breakdown))throw Error("Enable this dimension before using it as a breakdown.");
    query.set("groupBy",breakdown);
  }
  return "/metrics/preview?"+query;
}

/** Never add percentages, averages or distinct counts. Use exact values before formatting.
 * @param {Item} result @param {string} kind @param {boolean} grouped */
export function draftReading(result,kind,grouped){
  const points=/** @type {Item[]} */(result.points);
  const measured=points.filter(p=>!p.gap && (p.exactValue??p.value)!=null);
  const missing=points.length-measured.length;
  const additive=grouped && isAdditive(kind);
  const total=measured.length && additive ?
    measured.slice(1).reduce((sum,p)=>sum.plus(readingNumber(p)),readingNumber(measured[0])).toFixed() :
    !grouped ? measured[0]?.exactValue??measured[0]?.value : null;
  const caption=!points.length ? "No observations in this period" :
    !measured.length ? "No measured value" :
    total==null ? measured.length+" measured groups · "+result.unit :
    format(total,result.precision)+" "+result.unit;
  const expression=additive && measured.length>=2 && measured.length<=5 && !missing
    ? measured.map(p=>p.exactValue??p.value).join(" + ")+" = "+total : "";
  const rows=grouped?points.slice(0,50).map(p=>[
    groupLabel(p.group),p.gap?"No observations":format(p.exactValue??p.value,result.precision),
    p.gap?"—":p.exactValue??p.value??"—"
  ]):[];
  return {caption,expression,rows,more:grouped&&points.length>rows.length,missing};
}
