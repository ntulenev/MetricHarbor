import {isAdditive} from "./calculations.js";
import {Decimal} from "decimal.js";
import {calendar,groupLabel} from "./series.js";
/** @import {Item} from "./ui.js" */

/** @param {number} value */
export const nines=value=>Math.min(6,-Math.log10(Math.max(0,1-value/100)));
/** @param {number} value */
export function percentLabel(value){
  if(value<100&&value>99.99994)return ">99.9999%";
  return new Intl.NumberFormat("en",{maximumFractionDigits:4}).format(value)+"%";
}

/** @param {Item[]} points */
export function columnSum(points){
  const values=points.filter(p=>p.value!=null);
  return values.length?values.reduce((sum,p)=>sum.plus(p.exactValue??p.value),new Decimal(0)).toString():null;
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

/** @param {Item[]} points @param {string} type @param {boolean} rate @param {string} unit
 * @param {Item} [range] */
export function plotRows(points,type,rate,unit,range){
  /** @type {Map<string,Map<string,Item>>} */
  const buckets=new Map();
  const keys=new Set();
  /** @param {string} date */
  const period=date=>type==="quarterBar"?date.slice(0,4)+" Q"+Math.ceil(Number(date.slice(5,7))/3):date;
  if(range?.interval==="month"){
    for(const month of calendar(range.from,range.to,"month"))buckets.set(period(month),new Map());
  }
  for(const p of points){
    const label=period(p.date);
    const group=p.group==null?unit:groupLabel(p.group);
    const entries=buckets.get(label)||new Map();
    const prev=entries.get(group);
    entries.set(group,prev?{value:prev.value+p.value,group:p.group}:p);
    buckets.set(label,entries);
    if(type!=="shareBar"||p.value>0)keys.add(group);
  }
  const names=[...keys].sort();
  if(names.length*buckets.size>200000)throw Error("Filter to fewer groups before displaying this chart.");
  let invalid=false;
  const rows=[...buckets].sort(([a],[b])=>a.localeCompare(b)).map(([label,entries])=>{
    const total=[...entries.values()].reduce((sum,p)=>sum+p.value,0);
    if(type==="shareBar"&&rate&&total>0&&Math.abs(total-100)>0.001)invalid=true;
    const cells=names.map(name=>{
      const p=entries.get(name);
      if(!p||type!=="shareBar")return p??null;
      return total?{...p,share:100*p.value/total}:null;
    });
    return {label,cells};
  });
  return {names,rows,invalid};
}
