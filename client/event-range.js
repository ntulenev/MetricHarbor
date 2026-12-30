import {groupLabel} from "./series.js";
/** @import {Item} from "./ui.js" */
/** @typedef {{first:number,last:number,note:Item}} EventSpan */

/** @param {string} day @param {string} interval @param {number} hour */
function bucket(day,interval,hour){
  if(interval==="hour")return day+" "+String(hour).padStart(2,"0")+":00";
  if(interval==="month")return day.slice(0,7)+"-01";
  if(interval!=="week")return day;
  const tick=new Date(day);
  tick.setUTCDate(tick.getUTCDate()-(tick.getUTCDay()+6)%7);
  return tick.toISOString().slice(0,10);
}

/** Preserve context even during gaps in delivery.
 * @param {Item[]} notes @param {Item} data @param {string[]} names */
export function periodEvents(notes,data,names){
  return notes.filter(note=>(note.through||note.from)>=data.from&&note.from<data.to&&
    (note.group==null||names.includes(groupLabel(note.group))));
}

/** Clip before rounding to avoid attributing an event to a partial week outside the query.
 * @param {Item[]|undefined} notes @param {Item} data @param {string[]} labels
 * @param {string[]} names @returns {EventSpan[]} */
export function eventSpans(notes,data,labels,names){
  if(!notes?.length||!labels.length||data.interval==="total")return [];
  const indices=new Map(labels.map((label,i)=>[label,i]));
  const last=labels.length-1;
  return periodEvents(notes,data,names).flatMap(note=>{
    const end=note.through||note.from;
    const startKey=bucket(note.from,data.interval,note.hour??0);
    const endKey=bucket(end,data.interval,note.hour??23);
    if(startKey>labels[last]||endKey<labels[0])return [];
    return [{first:indices.get(startKey)??0,last:indices.get(endKey)??last,note}];
  }).sort((a,b)=>a.first-b.first||a.last-b.last);
}

/** Merge intersecting bands so coinciding events cannot darken the chart.
 * @param {EventSpan[]} events */
export function eventBands(events){
  /** @type {{first:number,last:number}[]} */
  const result=[];
  for(const {first,last} of events){
    const previous=result.at(-1);
    if(previous&&previous.last>=first)previous.last=Math.max(previous.last,last);
    else result.push({first,last});
  }
  return result;
}

/** @param {Item} item */
export const eventCaption=item=>item.from+(item.through?" – "+item.through:
  item.hour!=null?" "+String(item.hour).padStart(2,"0")+":00":"")+
  (item.group!=null?" · "+groupLabel(item.group):"")+" · "+item.kind+" · "+item.title;
