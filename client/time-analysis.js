import {isAdditive,readingNumber} from "./calculations.js";
/** @import {Item} from "./ui.js" */
export const days=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
export const modes=new Map([
  ["previous","Previous period"],["previousWeek","One week earlier"],
  ["previousMonth","One month earlier"],["previousYear","One year earlier"],
  ["cumulative","Running total"],...["7","30","90"].map(n=>
    /** @type {[string,string]} */(["rolling"+n,n+"-day moving average"]))
]);

/** @param {Item} w @param {Item} metric */
export function analysisChoices(w,metric){
  const daily=w.interval==="day";
  const additive=isAdditive(metric.aggregation);
  const supported=additive&&["line","bar","table"].includes(w.type);
  return [...modes].filter(([key])=>w.type==="kpi"?key.startsWith("previous"):
    supported&&(key==="cumulative"?["day","week","month"].includes(w.interval):daily&&key.startsWith("rolling")));
}

/** @param {Item} form @param {boolean} monthly */
export function readAnalysis(form,monthly){
  const mode=form.analysis&&form.analysis!=="previous"?form.analysis:null;
  const weekdays=days.flatMap((_,i)=>form["day"+i]?[i+1]:[]);
  if(!weekdays.length)throw Error("Select at least one reporting day.");
  const holidays=String(form.holidays||"").split(",").map(s=>s.trim()).filter(Boolean);
  if(holidays.length>366||new Set(holidays).size!==holidays.length||holidays.some(d=>
    !/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||
    new Date(d).toISOString().slice(0,10)!==d||d.startsWith("0000")))
    throw Error("Enter up to 366 unique dates as YYYY-MM-DD, separated by commas.");
  const sparkline=!!form.sparkline;
  const calendar=weekdays.length!==7||holidays.length>0;
  if(monthly&&(calendar||sparkline))throw Error("Turn off whole months before using daily reporting.");
  if(calendar&&(form.detail||form.record))throw Error("Remove the drill-down before changing reporting days.");
  if(mode&&!mode.startsWith("previous")&&(form.showGoal||form.detail||form.record||form.ranking))
    throw Error("Running totals and moving averages require a chart without a target, ranking or drill-down.");
  if(!calendar&&!mode&&!sparkline)return null;
  return {mode,sparkline,weekdays:weekdays.length===7?null:weekdays,holidays:holidays.length?holidays:null};
}

/** @param {Item} analysis */
export function analysisLabels(analysis){
  if(!analysis)return [];
  const labels=[];
  if(analysis.mode)labels.push(modes.get(analysis.mode));
  if(analysis.weekdays)labels.push(analysis.weekdays.map((/** @type {number} */ d)=>days[d-1]).join(", "));
  if(analysis.holidays?.length)labels.push("Excluded dates · "+analysis.holidays.length);
  return labels;
}

/** @param {Item[]} points */
export function sparkPath(points){
  const day=86400000;
  const valid=points.filter(p=>p.value!=null&&Number.isFinite(Date.parse(p.date)));
  if(valid.length<2)return null;
  const start=Date.parse(valid[0].date),span=Date.parse(valid.at(-1)?.date)-start;
  if(span<=0)return null;
  const values=valid.map(readingNumber);
  const min=values.reduce((a,b)=>a.lt(b)?a:b);
  const range=values.reduce((a,b)=>a.gt(b)?a:b).minus(min);
  const path=valid.map((p,i)=>{
    const date=Date.parse(p.date);
    const x=2+116*(date-start)/span,y=range.isZero()?16:29-26*values[i].minus(min).div(range).toNumber();
    return (i&&date-Date.parse(valid[i-1].date)===day?"L":"M")+x+","+y+"l0.01,0";
  }).join(" ");
  const delta=values[values.length-1].comparedTo(values[0]);
  return {path,trend:delta>0?"Up":delta<0?"Down":"Flat",from:valid[0].date,to:valid.at(-1)?.date};
}
