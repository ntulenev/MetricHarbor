/** @import {Item} from './ui.js' */
/** @param {string|null} group */
export function groupLabel(group) {
  if (group == null) return "(Missing)";
  if (group === "") return "(Empty)";
  return group==="All"||/^(\(|")|^\s|\s$/.test(group) ? JSON.stringify(group) : group;
}

/** CSV keeps the original unquoted value and a separate classification.
 * @param {string|null|undefined} groupBy @param {string|null} group */
export function groupState(groupBy,group){
  return !groupBy?"Ungrouped":group==null?"Missing":group===""?"Empty":"Value";
}

/** Divide only a published group label. Preserve any extra separators in the final column.
 * @param {string|null} label @param {number} count @returns {string[]} */
export function recordParts(label,count){
  const delimiter=" · ";
  const parts=label?label.split(delimiter):[groupLabel(label)];
  if(parts.length>count)parts.splice(count-1,parts.length-count+1,parts.slice(count-1).join(delimiter));
  while(parts.length<count)parts.push("");
  return parts;
}

/** @param {Item} result @param {Item} widget */
export function chartData(result, widget) {
  /** @type {Item[]} */
  const points = result.points;
  const grouped = widget.groupBy || points.some((p) => p.group != null);
  const timeline = points.some((p) => p.date);
  /** @type {Map<string,Map<string,Item>>} */
  const groups = new Map();
  for (const point of points) {
    const key = grouped ? groupLabel(point.group) : result.unit;
    const entries = groups.get(key) ?? new Map();
    entries.set(point.date ?? "", point);
    groups.set(key, entries);
  }
  // Keep the original reading in one index. Pointer and keyboard inspection can use the
  // exact decimal without creating a second serialized key for every returned point.
  /** @param {string} group @param {string} date */
  const exact=(group,date)=>groups.get(group)?.get(date)?.exactValue;
  /** @param {string} group @param {string} date */
  const point=(group,date)=>groups.get(group)?.get(date);
  if (!timeline)
    return {
      exact,point,
      labels: [...groups.keys()],
      series: [
        {
          name: result.unit,
          type: widget.type,
          data: [...groups.values()].map(g=>g.get("")?.value??null),
        },
      ],
    };
  const labels = readingCalendar(result,widget.analysis);
  // Expand only the group window being read. Sparse histories can contain many distinct groups.
  return {
    exact,point,
    labels,
    series: [...groups].map(([name, values]) => ({
      name,
      type: widget.type,
      /** @param {string[]} window */
      forLabels(window) { return window.map(label=>values.get(label)?.value??null); },
      lastObservation() {
        let last="";
        for(const [date,point] of values)if(point.value!=null&&date>last)last=date;
        return labels.lastIndexOf(last);
      },
      get data() { return this.forLabels(labels); },
    })),
  };
}

const maxBuckets=30000;
/** @type {{from:string,to:string,interval:string,labels:string[]}|undefined} */
let sharedCalendar;

/** @param {Item} data @param {Item} [analysis] */
export function readingCalendar(data,analysis){
  if(!data.interval||data.interval==="total")return [];
  if(!analysis?.weekdays?.length&&!analysis?.holidays?.length&&
      (data.interval!=="hour"||!data.timeZone||data.timeZone==="UTC")){
    // Sibling plots often have identical date buckets. Share the generation
    // work for this render batch only, with an independent array per chart.
    const {from,to,interval}=data;
    if(!sharedCalendar||sharedCalendar.from!==from||sharedCalendar.to!==to||sharedCalendar.interval!==interval){
      const labels=calendar(from,to,interval);
      if(!sharedCalendar)queueMicrotask(()=>{sharedCalendar=undefined;});
      sharedCalendar={from,to,interval,labels};
    }
    return sharedCalendar.labels.slice();
  }
  const holidays=new Set(analysis?.holidays||[]);
  /** @param {string} day */
  const included=day=>!holidays.has(day)&&(!analysis?.weekdays?.length||
    analysis.weekdays.includes(new Date(day).getUTCDay()||7));
  /** @type {Set<string>} */
  const result=new Set();
  if(data.interval==="hour"){
    // Enumerate actual instants so daylight-saving gaps are not flagged as lost data.
    // Repeated hours share the same local bucket in the readings API.
    const clock=new Intl.DateTimeFormat("en-CA",{timeZone:data.timeZone||"UTC",hourCycle:"h23",
      year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit"});
    const hour=3600000;
    const offsetMargin=15*hour;
    const end=Date.parse(data.to)+offsetMargin;
    if(Date.parse(data.to)-Date.parse(data.from)>maxBuckets*hour)
      throw Error("Choose a shorter period or a coarser interval.");
    for(let time=Date.parse(data.from)-offsetMargin;time<end;time+=hour){
      const parts=Object.fromEntries(clock.formatToParts(time).map(part=>[part.type,part.value]));
      const date=parts.year+"-"+parts.month+"-"+parts.day;
      if(date>=data.from&&date<data.to&&included(date))result.add(date+" "+parts.hour+":00");
    }
    return [...result];
  }
  for(const date of calendar(data.from,data.to,"day")){
    if(!included(date))continue;
    if(data.interval==="week"){
      const day=new Date(date);
      day.setUTCDate(day.getUTCDate()-(day.getUTCDay()+6)%7);
      result.add(day.toISOString().slice(0,10));
    }else result.add(data.interval==="month"?date.slice(0,7)+"-01":date);
  }
  return [...result];
}

/** @param {string} from @param {string} to @param {string} interval */
export function calendar(from, to, interval) {
  const tick = new Date(from);
  const stop = Date.parse(to);
  if (interval === "week")
    tick.setUTCDate(tick.getUTCDate() - ((tick.getUTCDay() + 6) % 7));
  if (interval === "month") tick.setUTCDate(1);
  const labels = [];
  while (tick.getTime() < stop) {
    if (labels.length >= maxBuckets)
      throw new Error("Choose a shorter period or a coarser interval.");
    labels.push(
      tick
        .toISOString()
        .slice(0, interval === "hour" ? 16 : 10)
        .replace("T", " "),
    );
    if (interval === "month") tick.setUTCMonth(tick.getUTCMonth() + 1);
    else if (interval === "hour") tick.setUTCHours(tick.getUTCHours() + 1);
    else tick.setUTCDate(tick.getUTCDate() + (interval === "week" ? 7 : 1));
  }
  return labels;
}
/** Read one page of a sparse time series without materializing every group and bucket.
 * @param {Item} data @param {Item} widget */
export function calendarRows(data,widget){
  const model=chartData(data,widget);
  const names=model.series.map(s=>s.name);
  const length=model.labels.length*names.length;
  /** @param {number} start @param {number} end @returns {Item[]} */
  function slice(start,end){
    return Array.from({length:Math.min(length,end)-start},(_,i)=>{
      const index=start+i;
      const date=model.labels[Math.floor(index/names.length)];
      const name=names[index%names.length];
      return model.point(name,date)??{date,gap:true,name,value:null};
    });
  }
  return {length,slice};
}

/** @type {Map<number,Intl.NumberFormat>} */
const formats=new Map();
/** @param {number|`${number}`|null} value @param {number} precision */
export function format(value,precision){
  if(value==null)return "No value";
  let formatter=formats.get(precision);
  if(!formatter){
    formatter=new Intl.NumberFormat("en-US",{
      minimumFractionDigits:precision, maximumFractionDigits:precision
    });
    formats.set(precision,formatter);
  }
  return formatter.format(value);
}

/**
 * Reserve a right margin for short labels only when all lines end in the
 * last bucket and have enough vertical separation on a zero-based axis.
 * @param {{ name: string, data: (number|null)[] }[]} series
 * @param {number} width
 * @param {number} height
 * @param {(text:string)=>number} [measure]
 */
export function canLabelLines(series, width, height, measure) {
  const minimumWidth = 440;
  const labelHeight = 22;
  const axesAndFooter = 120;
  if (width < minimumWidth || series.length < 2 || series.length > 4)
    return false;
  /** @type {number[]} */
  const ends = [];
  let low = 0,
    high = 0;
  for (const { name, data } of series) {
    const end = data.at(-1);
    if (!name || name.length > 10 || (measure && measure(name)>84) || end == null || data.length < 2)
      return false;
    ends.push(end);
    for (const value of data) {
      if (value == null) continue;
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
  }
  // Allow for rounding outwards to the next tick on each side.
  const range = (high - low) * 1.5;
  ends.sort((a, b) => a - b);
  return (
    range > 0 &&
    ends
      .slice(1)
      .every(
        (end, i) =>
          (end - ends[i]) * (height - axesAndFooter) >= labelHeight * range,
      )
  );
}

/** @param {string} label @param {Item} data */
export function periodLabel(label,data){
  if(!label||!["week","month"].includes(data.interval))return label||"Total";
  const next=new Date(label);
  if(data.interval==="week")next.setUTCDate(next.getUTCDate()+7);
  else next.setUTCMonth(next.getUTCMonth()+1);
  const end=next.toISOString().slice(0,10);
  const from=label<data.from?data.from:label;
  const to=end>data.to?data.to:end;
  const last=new Date(Date.parse(to)-86400000).toISOString().slice(0,10);
  return from+" – "+last+(from!==label||to!==end?" (partial)":"");
}

/** @type {Intl.DateTimeFormat|undefined} */
let months;

/** Keep years visible across windows of a multi-year query.
 * @param {string} label @param {string} interval @param {boolean} spansYears */
export function timeTick(label,interval,spansYears){
  if(interval==="month"){
    months??=new Intl.DateTimeFormat("en",{month:"short",year:"numeric",timeZone:"UTC"});
    return months.format(new Date(label));
  }
  return spansYears?label:label.slice(5);
}
