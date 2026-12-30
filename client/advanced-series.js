/** @import {Item} from "./ui.js" */
export const chartChoices=["kpi","line","bar",["stackedBar","Stacked bars"],"table"];

/** @param {string} type */
export const isAdvanced=type=>type==="stackedBar";

/** @param {string} type */
export function chartHint(type){
  if(type==="stackedBar")return "Choose Sum or Row count, a time interval and a group. Signs stack separately.";
  return "";
}

/** @param {Item} form @param {Item} metric */
export function checkChart(form,metric){
  if(!isAdvanced(form.type))return;
  if(form.interval==="total"||!form.group||!metric.dimensions.includes(form.group))
    throw Error("Choose a time interval and a dimension to group by.");
  if(form.type==="stackedBar"&&!["sum","countRows"].includes(metric.aggregation))
    throw Error("Stacked bars require a sum or a row count. Choose a different metric or chart.");
}

/** Preserve a missing series as a gap. A negative value starts below the zero line.
 * @param {(number|null)[]} values */
export function stack(values){
  let positive=0,negative=0;
  const segments=values.map(value=>{
    if(value==null)return null;
    const base=value<0?negative:positive;
    const end=base+value;
    if(value<0)negative=end;
    else positive=end;
    return {base,end};
  });
  return {segments,positive,negative,complete:!values.includes(null)};
}

/** @param {number} length @param {number} start @param {number} size */
export function windowOf(length,start,size){
  const count=Math.max(1,Math.min(length,Math.floor(size)));
  return {count,start:Math.min(Math.max(0,length-count),Math.max(0,Math.floor(start)))};
}

/** @param {number} x @param {number} width @param {number} count */
export function cellIndex(x,width,count){
  return Math.max(0,Math.min(count-1,Math.floor(x/Math.max(1,width)*count)));
}
