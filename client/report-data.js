import {isAdditive,readingNumber} from "./calculations.js";
import {readingCalendar,groupLabel} from "./series.js";
/** @import {Item} from "./ui.js" */

export const ninesLimit=6;
/** @param {number} value */
export const nines=value=>Math.min(ninesLimit,-Math.log10(Math.max(0,1-value/100)));
/** @param {number|string} value */
export function percentLabel(value){
  const percent=readingNumber({value});
  if(percent.lt(100)&&percent.gt("99.99994"))return ">99.9999%";
  if(percent.gt(0)&&percent.lt("0.00005"))return "<0.0001%";
  return percent.toDecimalPlaces(4).toFixed()+"%";
}

/** @param {Item[]} points */
export function columnSum(points){
  let total=readingNumber({value:0}),known=false;
  for(const p of points){
    if(p.value==null)continue;
    total=total.plus(p.exactValue??p.value);
    known=true;
  }
  return known?total.toFixed():null;
}

/** Preserve the decimal percentage until drawing positions.
 * @param {Item} point @param {string} total */
export function shareOf(point,total){
  if(total==="0"||point.value==null)return null;
  return readingNumber(point).times(100).dividedBy(total).toFixed();
}

/** @param {Item} panel @param {Item[]} members @param {Item[]} metrics */
export function compatiblePanel(panel,members,metrics){
  if(members.some(w=>w.analysis))
    throw Error("Remove time analysis and reporting calendars before combining charts.");
  if(members.some(w=>w.groupBy!==members[0].groupBy||!!w.wholeMonths!==!!members[0].wholeMonths))
    throw Error("Match the grouping and monthly data settings.");
  const additive=metrics.every(m=>isAdditive(m.aggregation));
  if(!additive&&panel.mode==="stack")throw Error("Stacked charts require additive metrics.");
  return {...panel,totals:panel.totals&&additive};
}

/** @param {Item[]} series */
export function joinRows(series){
  /** @type {Map<string,(Item|null)[]>} */
  const rows=new Map();
  if(series.length){
    for(const label of readingCalendar(series[0]))rows.set(label, Array(series.length).fill(null));
  }
  series.forEach((s,i)=>{
    for(const point of s.points){
      const key=point.group==null&&point.date?point.date:groupLabel(point.group);
      const cells=rows.get(key)||Array(series.length).fill(null);
      if(cells[i])throw Error("Duplicate comparison key");
      cells[i]=point;
      rows.set(key,cells);
    }
  });
  return [...rows].map(([label,cells])=>({label,cells})).sort((a,b)=>a.label.localeCompare(b.label));
}

/** @param {Item[]} points @param {string} type @param {string} aggregation @param {string} unit
 * @param {Item} [range] @param {Item} [widget] */
export function plotRows(points,type,aggregation,unit,range,widget){
  const shares=type==="shareBar";
  const commonTotal=aggregation==="percentOfTotal";
  // A set of independent rates can sum to 100 by coincidence.
  if(shares&&!isAdditive(aggregation)&&!commonTotal)return {names:[],rows:[],invalid:true};
  let invalid=false;
  /** @type {Map<string,Map<string,Item>>} */
  const buckets=new Map();
  /** @type {Set<string>} */
  const keys=new Set();
  const measuredPeriods=new Set();
  const grouped=shares||widget?.groupBy||points.some(p=>p.group!=null);
  /** @param {string} date */
  const period=date=>type==="quarterBar"?date.slice(0,4)+" Q"+Math.ceil(Number(date.slice(5,7))/3):date;
  const dates=range?new Set(readingCalendar(range,widget?.analysis)):null;
  for(const date of dates??[])buckets.set(period(date),new Map());
  for(const p of points){
    if(dates&&range?.interval&&range.interval!=="total"&&!dates.has(p.date))continue;
    const label=period(p.date);
    measuredPeriods.add(label);
    const group=grouped?groupLabel(p.group):unit;
    keys.add(group);
    const entries=buckets.get(label)||new Map();
    buckets.set(label,entries);
    if(p.value==null)continue;
    const prev=entries.get(group);
    if(!prev)entries.set(group,p);
    else{
      const amount=readingNumber(prev).plus(p.exactValue??p.value);
      entries.set(group,{value:amount.toNumber(),exactValue:amount.toFixed(),group:p.group});
    }
  }
  const names=[...keys].sort();
  if(names.length*buckets.size>200000)throw Error("Filter to fewer groups before displaying this chart.");
  const rows=[...buckets].sort(([a],[b])=>a.localeCompare(b)).map(([label,entries])=>{
    const total=shares?columnSum([...entries.values()]):null;
    const zeroTotal=total==="0";
    if(commonTotal&&total&&!zeroTotal&&readingNumber({value:total}).minus(100).abs().gt("0.001"))invalid=true;
    const cells=names.map(name=>{
      const p=entries.get(name);
      if(!p||total==null)return p??null;
      const exactShare=shareOf(p,total);
      return {...p,exactShare,share:exactShare==null?null:Number(exactShare)};
    });
    return {label,cells,zeroTotal,emptyMeasure:measuredPeriods.has(label)&&entries.size===0};
  });
  if(invalid)return {names:[],rows:[],invalid};
  return {names,rows,invalid};
}
