import {changes} from "./edition-data.js";
import {Decimal} from "decimal.js";

// A difference can span all 29 integer digits and 28 fractional places of two .NET decimals.
const Amount=Decimal.clone({precision:60});
/** @import {Item} from "./ui.js" */

/** @param {Item} period */
function filters(period){
  return JSON.stringify(Object.entries({...period.filters,...period.anyOf}).sort()
    .map(([key,v])=>[key,[...(Array.isArray(v)?v:[v])].sort()]));
}

/** @param {Item} current @param {Item} baseline */
export function eligible(current,baseline){
  return current.id!==baseline.id&&current.status==="published"&&baseline.status==="published"&&
    current.dashboard===baseline.dashboard&&current.page===baseline.page&&
    current.publication===baseline.publication&&filters(current.selection)===filters(baseline.selection);
}

/** @param {Item} calculation */
function definition(calculation){
  const analysis=calculation.analysis;
  return JSON.stringify([calculation.aggregation,calculation.groupBy,!!calculation.comparePrevious,
    !!calculation.wholeMonths,analysis?.mode,!!analysis?.sparkline,
    [...(analysis?.weekdays||[])].sort(),[...(analysis?.holidays||[])].sort()]);
}

/** @param {Item} current @param {Item} baseline */
export function compatible(current,baseline){
  if(!eligible(current,baseline)||current.readings.length!==baseline.readings.length)return false;
  const others=new Map(baseline.readings.map((/** @type {Item} */ row)=>[row.widget,row]));
  if(others.size!==baseline.readings.length)return false;
  return current.readings.every((/** @type {Item} */ a)=>{
    const b=/** @type {Item|undefined} */(others.get(a.widget));
    others.delete(a.widget);
    return b&&a.metric===b.metric&&a.calculation&&b.calculation&&
      !!a.calculation.aggregation&&definition(a.calculation)===definition(b.calculation)&&
      ["version","unit","timeZone","interval","emptyIntersection"].every(key=>a.data[key]===b.data[key])&&
      filters(a.data)===filters(b.data);
  });
}

const dayMs=86400000;
/** @param {string} date @param {string} interval */
function bucket(date,interval){
  const instant=new Date(date);
  if(interval==="month")return instant.getUTCFullYear()*12+instant.getUTCMonth();
  const day=instant.getTime()/dayMs;
  // Day zero is a Thursday. Week buckets start on Monday.
  return interval==="week"?Math.floor((day+3)/7):day;
}

/** @param {Item} data */
function relative(data){
  const base=bucket(data.from,data.interval);
  /** @type {Map<string,string>} */
  const dates=new Map();
  const points=data.points.map((/** @type {Item} */ p)=>{
    if(!p.date)return p;
    const date=String(bucket(p.date,data.interval)-base).padStart(6,"0");
    dates.set(date,p.date);
    return {...p,date};
  });
  return {dates,points};
}

/** @param {Item} before @param {Item} after */
export function aligned(before,after){
  const a=relative(before),b=relative(after);
  return changes(a.points,b.points).map(row=>{
    const key=row.point?.date;
    // A longer calendar has no counterpart for its extra periods. An explicit gap
    // inside a shared period is different, since an observation can fill that gap.
    const extra=key&&a.dates.has(key)!==b.dates.has(key)&&
      (before.from!==after.from||before.to!==after.to);
    return {...row,state:extra?"Unpaired":row.state,earlier:a.dates.get(key),later:b.dates.get(key),
      difference:row.before==null||row.after==null?null:
        new Amount(row.after).minus(row.before).toFixed()};
  });
}
