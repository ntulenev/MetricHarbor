/** @param {Date} time @param {string} zone @param {string} cadence */
function calendar(time,zone,cadence){
  const day=new Intl.DateTimeFormat("sv-SE",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit"}).format(time);
  const local=new Date(day+"T00:00:00Z");
  const weekly=cadence==="weekly";
  if(weekly)local.setUTCDate(local.getUTCDate()-(local.getUTCDay()+6)%7);
  else local.setUTCDate(1);
  if(weekly)local.setUTCDate(local.getUTCDate()-7);
  else local.setUTCMonth(local.getUTCMonth()-1);
  const start=local.toISOString().slice(0,10);
  return [start,...[0,1,2].map(()=>{
    if(weekly)local.setUTCDate(local.getUTCDate()+7);
    else local.setUTCMonth(local.getUTCMonth()+1);
    return local.toISOString().slice(0,10);
  })];
}

/** @param {Date} time @param {string} zone @param {string} cadence */
export function nextRuns(time,zone,cadence){
  return calendar(time,zone,cadence).slice(2);
}

/** @param {Date} time @param {string} zone @param {string} cadence */
export function completedPeriod(time,zone,cadence){
  return calendar(time,zone,cadence).slice(0,2);
}

/** Account for a replaced schedule only once in the annual projection.
 * @param {Record<string,number>} capacity @param {string} frequency
 * @param {{frequency:string,enabled:boolean}} [previous] */
export function projectedRuns(capacity,frequency,previous){
  const before=previous?.enabled?capacity[previous.frequency]:0;
  return capacity.annual-before+capacity[frequency];
}

/** @import {Item} from "./ui.js" */

/** @param {Item} view @param {Map<string,string>} names */
export function approvedFilters(view,names){
  return view.selection.filters.map((/** @type {Item} */ filter)=>
    (names.get(filter.field)||filter.field)+" = "+filter.values.join(" or ")).join(" · ")||"All values";
}

/** @param {Item} view @param {Item|undefined} source @param {Map<string,string>} names */
export function reviewedSource(view,source,names){
  const page=source?.design.pages.find((/** @type {Item} */ p)=>p.id===view.page);
  return [view.name+" · v"+view.revision,page?.name||"Page unavailable","Publication "+view.publication,
    approvedFilters(view,names)].join(" · ");
}

/** @param {string} frequency @param {Item} view */
export function approval(frequency,view){
  return {frequency,enabled:true,viewRevision:view.revision,publication:view.publication};
}
