import {readingNumber} from "./calculations.js";
import {readingCalendar,groupLabel} from "./series.js";
/** @import {Item} from "./ui.js" */

/** @param {Item} data @param {Item} [analysis] */
export function expectedBuckets(data,analysis){
  return new Set(readingCalendar(data,analysis));
}

/** @param {Item[]} points */
function outliers(points){
  if(points.length<8)return [];
  const values=points.map(readingNumber);
  const sorted=[...values].sort((a,b)=>a.comparedTo(b));
  /** @param {number} q */
  const percentile=q=>{
    const i=(sorted.length-1)*q;
    const start=sorted[Math.floor(i)];
    return start.plus(sorted[Math.ceil(i)].minus(start).times(i%1));
  };
  const lower=percentile(.25),upper=percentile(.75);
  const margin=upper.minus(lower).times(1.5);
  const low=lower.minus(margin),high=upper.plus(margin);
  return points.filter((_,i)=>values[i].lt(low)||values[i].gt(high));
}

/** @param {Item} data @param {Item} widget */
export function readingQuality(data,widget){
  if(data.interval==="total"&&!data.sparkline)return null;
  const daily=data.interval==="total";
  const elapsedDays=(Date.parse(data.to)-Date.parse(data.from))/86400000;
  const bucketLimit=30000;
  if(elapsedDays*(data.interval==="hour"?24:1)>bucketLimit)return null;
  const expected=expectedBuckets(daily?{...data,interval:"day"}:data,widget.analysis);
  const observed=new Set();
  /** @type {Map<string,Item[]>} */
  const groups=new Map();
  for(const p of daily?data.sparkline:data.points){
    if(!expected.has(p.date)||p.value==null)continue;
    observed.add(p.date);
    const group=groupLabel(p.group);
    const series=groups.get(group)||[];
    series.push(p);
    groups.set(group,series);
  }
  const missing=[...expected].filter(date=>!observed.has(date));
  const scan=widget.analysis?.mode!=="cumulative";
  const unusual=scan?[...groups.values()].flatMap(outliers):[];
  const eligible=scan&&[...groups.values()].some(list=>list.length>=8);
  const percent=expected.size?100*observed.size/expected.size:null;
  return {missing,expected:expected.size,observed:observed.size,percent,unusual,eligible,daily};
}

/** @param {Item} metric @param {Item} data */
export function freshness(metric,data){
  if(!data.lastImportedAt)return "No delivery";
  if(!metric.freshnessHours)return "No freshness limit";
  return (data.stale?"Overdue":"Within limit")+" · "+metric.freshnessHours+" h";
}
