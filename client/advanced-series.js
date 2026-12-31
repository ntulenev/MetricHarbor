import {isAdditive} from "./calculations.js";
/** @import {Item} from "./ui.js" */
import {tickStep} from "./timeline-scale.js";
import {readingCalendar} from "./series.js";
export const reportTypes=["ring","shareBar","availability","quarterBar","labelBar"];
export const chartChoices=["kpi",["labelBar","Labeled bars"],["ring","Ring"],["shareBar","100% stacked bars"],
  ["availability","Availability (nines)"],["quarterBar","Calendar quarters"],"line","bar",["stackedBar","Stacked bars"],["heatmap","Heatmap"],["dualAxis","Dual axis"],"table"];

/** @param {string} type */
export const isAdvanced=type=>type==="stackedBar"||type==="heatmap"||type==="dualAxis";

/** @param {string} type */
export function chartHint(type){
  if(type==="ring")return "Choose a grouped total with additive, non-negative counts or sums.";
  if(type==="labelBar")return "Choose a time interval without grouping.";
  if(type==="availability")return "Choose an ungrouped percentage by period.";
  if(type==="shareBar")return "Choose grouped counts, sums or shares of the same population by period.";
  if(type==="quarterBar")return "Choose monthly counts or sums. Each calendar quarter combines its visible months.";
  if(type==="dualAxis")return "Choose two metrics with different units, the same time zone and a time interval. No grouping.";
  if(type==="heatmap")return "Choose a time interval and a group for the rows. Hatched cells have no observation.";
  if(type==="stackedBar")return "Choose a sum or count (including conditional), a time interval and a group. Signs stack separately.";
  return "";
}

/** @param {Item} form @param {Item} metric @param {Item} [right] */
export function checkChart(form,metric,right){
  const additive=isAdditive(metric.aggregation);
  if(form.type==="ring"&&(!additive||form.interval!=="total"||!form.group)||
    form.type==="labelBar"&&(form.interval==="total"||form.group)||
    form.type==="availability"&&(form.interval==="total"||form.group||metric.unit!=="%")||
    form.type==="shareBar"&&(!form.group||form.interval==="total"||!additive&&!["ratioOfSums","percentOfTotal"].includes(metric.aggregation))||
    form.type==="quarterBar"&&(!additive||form.interval!=="month"))
    throw Error(chartHint(form.type));
  if(form.type==="dualAxis"){
    if(!right||right.id===metric.id||right.unit.toLowerCase()===metric.unit.toLowerCase()||
      right.schema.timeZone!==metric.schema.timeZone||form.interval==="total"||form.group)
      throw Error(chartHint(form.type));
    return;
  }
  if(!isAdvanced(form.type))return;
  if(form.interval==="total"||!form.group||!metric.dimensions.includes(form.group))
    throw Error("Choose a time interval and a dimension to group by.");
  if(form.type==="stackedBar"&&!additive)
    throw Error("Stacked bars require a sum or a row count. Choose a different metric or chart.");
}

/** Align by calendar bucket, never by ordinal position in a sparse response.
 * @param {Item} left @param {Item} right @param {Item} metric @param {Item} other */
export function pairSeries(left,right,metric,other){
  if(["from","to","timeZone","interval"].some(key=>left[key]!==right[key]))
    throw Error("The two series cover different periods. Reload the dashboard.");
  const labels=readingCalendar(left);
  const series=[left,right].map((data,slot)=>{
    const source=slot?other:metric;
    const name=(slot?"Right":"Left")+" · "+source.name+" ("+data.unit+")";
    const points=/** @type {Item[]} */(data.points);
    return {name,data,byDate:new Map(points.map(p=>[p.date,p]))};
  });
  /** @param {string} name @param {string} date */
  const point=(name,date)=>series.find(s=>s.name===name)?.byDate.get(date);
  return {labels,series,point};
}

/** Keep zero aligned and both scales fixed over the full query, even when a line is hidden.
 * @param {Item[]} readings */
export function pairedScale(readings){
  const bounds=readings.map(s=>heatScale(s.points));
  const negative=bounds.some(b=>b.low<0);
  const positive=bounds.some(b=>b.high>0)||!negative;
  const zero=negative?(positive ? .5 : 0):1;
  const ticks=negative?(positive?[-1,-.5,0,.5,1]:[-1,-.75,-.5,-.25,0]):[0,.25,.5,.75,1];
  const intervals=negative&&positive?2:4;
  return bounds.map(({extent},slot)=>{
    const data=readings[slot];
    const whole=data.precision===0&&data.points.every((/** @type {Item} */ p)=>p.value==null||Number.isInteger(p.value));
    const magnitude=whole?tickStep(extent,intervals,true)*intervals:extent||1;
    /** @param {number} value */
    const position=value=>zero-value/magnitude*(negative&&positive ? .5 : 1);
    return {position,ticks:ticks.map(f=>f*magnitude)};
  });
}

/** Use one domain for every zoom level, date window and group choice.
 * @param {Item[]} points */
export function heatScale(points){
  let low=0,high=0;
  for(const p of points){
    if(p.value==null)continue;
    low=Math.min(low,p.value);
    high=Math.max(high,p.value);
  }
  const extent=Math.max(-low,high);
  return {low,high,extent};
}

/** @param {number|null} value @param {number} extent */
export function intensity(value,extent){
  if(value==null)return null;
  if(value===0||!extent)return 0;
  return Math.sign(value)*Math.min(1,.18+.82*Math.abs(value)/extent);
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

/** A final toggle restores every series. Never leave a blank plot.
 * @param {string[]} names @param {Set<string>} hidden @param {string} name @param {boolean} isolate */
export function toggleSeries(names,hidden,name,isolate){
  if(isolate){
    const only=hidden.size===names.length-1&&!hidden.has(name);
    hidden.clear();
    if(!only)for(const item of names)if(item!==name)hidden.add(item);
  }else if(hidden.has(name))hidden.delete(name);
  else if(hidden.size<names.length-1)hidden.add(name);
  else hidden.clear();
}

/** @param {string} key @param {number} column @param {number} row
 * @param {number} count @param {number} height */
export function navigateCell(key,column,row,count,height){
  switch(key){
    case "ArrowUp": if(!height)return null; row--;break;
    case "ArrowDown": if(!height)return null; row++;break;
    case "ArrowLeft": column--;break;
    case "ArrowRight": column++;break;
    case "Home": column=0;break;
    case "End": column=count-1;break;
    default:return null;
  }
  return {column:Math.max(0,Math.min(column,count-1)),row:Math.max(0,Math.min(row,height-1))};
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
