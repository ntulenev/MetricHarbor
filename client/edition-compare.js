import {changes} from "./edition-data.js";
import {readingNumber} from "./calculations.js";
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

/** @param {Item} current @param {Item} baseline */
export function compatible(current,baseline){
  if(!eligible(current,baseline)||current.readings.length!==baseline.readings.length)return false;
  return current.readings.every((/** @type {Item} */ a)=>{
    const b=baseline.readings.find((/** @type {Item} */ p)=>p.widget===a.widget);
    return b&&a.metric===b.metric&&a.calculation&&b.calculation&&
      a.calculation.aggregation===b.calculation.aggregation&&a.calculation.groupBy===b.calculation.groupBy&&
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
    return {...row,earlier:a.dates.get(key),later:b.dates.get(key),
      difference:row.before==null||row.after==null?null:
        readingNumber({exactValue:row.after}).minus(row.before).toFixed()};
  });
}
