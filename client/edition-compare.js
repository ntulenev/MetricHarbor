import {readingCalendar} from "./series.js";
import {changes} from "./edition-data.js";
import {reviewReadings} from "./edition-layout.js";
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

/** Use half-open calendar months when aligned, otherwise the same number of days.
 * @param {Item} period */
function preceding({from,to}){
  const first=new Date(from),end=new Date(to);
  if(!(end>first))return null;
  if(first.getUTCDate()===1&&end.getUTCDate()===1){
    const months=(end.getUTCFullYear()-first.getUTCFullYear())*12+end.getUTCMonth()-first.getUTCMonth();
    first.setUTCMonth(first.getUTCMonth()-months);
  }else first.setTime(2*first.getTime()-end.getTime());
  return first.getUTCFullYear()<1?null:{from:first.toISOString().slice(0,10),to:from};
}

/** @param {Item} current @param {Item[]} history
 * @returns {{item?:Item,message:string}} */
export function suggestion(current,history){
  const range=preceding(current.selection);
  if(!range)return {message:"Choose a baseline manually for this reporting period."};
  const label=range.from+" to "+range.to+" (exclusive)";
  const matches=history.filter(item=>item.status==="published"&&item.from===range.from&&item.to===range.to);
  const candidates=matches.filter(item=>eligible(current,item));
  if(!candidates.length)return {message:matches.length?
    "The publication or filters changed for "+label+". Choose another matching edition.":
    "No published edition covers "+label+". Choose another period manually."};
  if(candidates.length>1)return {message:"Multiple editions cover "+label+". Choose the intended original or correction."};
  const item=candidates[0];
  if(item.incomplete)return {message:"The edition for "+label+" is incomplete. Review it before using it manually."};
  if(current.readings?.length&&current.readings.every((/** @type {Item} */ r)=>
    r.data.from!==current.selection.from||r.data.to!==current.selection.to))
    return {message:"All widgets use custom dates. Choose a baseline and check each widget’s dates."};
  return {item,message:label+" · "+(item.previous?"Correction":"Original")+" · Complete"};
}

/** @param {Item} current @param {Item} baseline */
export function fixedDates(current,baseline){
  if(current.selection.from===baseline.selection.from&&current.selection.to===baseline.selection.to)return [];
  const previous=new Map(baseline.readings.map((/** @type {Item} */ r)=>[r.widget,r.data]));
  return reviewReadings(current.readings).filter(r=>{
    const data=/** @type {Item|undefined} */(previous.get(r.widget));
    return data&&r.data.from===data.from&&r.data.to===data.to;
  }).map(r=>r.reviewTitle||r.title);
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
  return eligible(current,baseline)&&matchingReadings(current,baseline);
}

/** Verify calculation metadata independently of the workflow's status and lineage rules.
 * @param {Item} current @param {Item} baseline */
export function matchingReadings(current,baseline){
  if(current.readings.length!==baseline.readings.length)return false;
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

/** @param {Item} data @param {Item} [analysis] */
function relative(data,analysis){
  const base=bucket(data.from,data.interval);
  /** @type {Map<string,string>} */
  const dates=new Map();
  const points=data.points.map((/** @type {Item} */ p)=>{
    if(!p.date)return p;
    const date=String(bucket(p.date,data.interval)-base).padStart(6,"0");
    dates.set(date,p.date);
    return {...p,date};
  });
  const last=data.to?bucket(new Date(Date.parse(data.to)-dayMs).toISOString().slice(0,10),data.interval)-base:null;
  // Match by calendar position, never by ordinal working day. Use the same
  // included buckets as charts, including partially covered weeks and months.
  const expected=data.to&&(analysis?.weekdays?.length||analysis?.holidays?.length)?
    new Set(readingCalendar(data,analysis).map(date=>bucket(date,data.interval)-base)):null;
  return {dates,points,last,expected};
}

/** @param {Item} item */
function percentage(item){
  return item.data.unit==="%"||["percentOfTotal","ratioOfSums"].includes(item.calculation?.aggregation);
}

/** @param {Item} item @param {string} difference */
export function differenceText(item,difference){
  return (new Amount(difference).gt(0)?"+":"")+difference+" "+
    (percentage(item)?new Amount(difference).abs().eq(1)?"percentage point":"percentage points":item.data.unit);
}

/** @param {Item} before @param {Item} after @param {Item} row */
function crossing(before,after,row){
  const a=before.data.goal,b=after.data.goal;
  if(!a||!b||a.direction!==b.direction||!new Amount(a.target).eq(b.target))return "";
  /** @param {string} raw */
  const meets=raw=>a.direction==="atMost"?new Amount(raw).lte(a.target):new Amount(raw).gte(a.target);
  const met=meets(row.after);
  return met===meets(row.before)?"":met?"Target reached":"Target lost";
}

/** Compute once for the summary, row navigation and exact comparison.
 * @param {Item} before @param {Item} after */
export function evidence(before,after){
  const rows=aligned(before.data,after.data,before.calculation?.analysis,after.calculation?.analysis);
  /** @type {Map<string,{count:number,index:number}>} */
  const counts=new Map();
  rows.forEach((row,index)=>{
    const part=counts.get(row.state);
    if(part)part.count++;
    else counts.set(row.state,{index,count:1});
  });
  const first=rows[0];
  const kpi=after.presentation?.type==="kpi"&&rows.length===1&&first.state==="Changed"&&
    first.difference!=null?{
      before:first.before,after:first.after,unit:after.data.unit,
      delta:differenceText(after,first.difference),crossing:crossing(before,after,first),goal:after.data.goal,
      relative:percentage(after)||!new Amount(first.before).gt(0)?null:
        new Amount(first.difference).div(new Amount(first.before).abs()).times(100).toFixed(2)
    }:null;
  return {rows,counts,kpi,title:after.reviewTitle||after.title,widget:after.widget};
}

/** @param {Item} before @param {Item} after @param {Item} [beforeAnalysis] @param {Item} [afterAnalysis] */
export function aligned(before,after,beforeAnalysis,afterAnalysis){
  const a=relative(before,beforeAnalysis),b=relative(after,afterAnalysis);
  return changes(a.points,b.points).map(row=>{
    const key=row.point?.date;
    // A longer calendar has no counterpart for its extra periods. An explicit gap
    // inside a shared period is different, since an observation can fill that gap.
    const excluded=key&&(a.expected?.has(Number(key))===false||b.expected?.has(Number(key))===false);
    const extra=excluded||key&&(a.last!=null&&b.last!=null?Number(key)>Math.min(a.last,b.last):
      a.dates.has(key)!==b.dates.has(key)&&(before.from!==after.from||before.to!==after.to));
    return {...row,state:extra?"Unpaired":row.state,earlier:a.dates.get(key),later:b.dates.get(key),
      difference:extra||row.before==null||row.after==null?null:
        new Amount(row.after).minus(row.before).toFixed()};
  });
}
