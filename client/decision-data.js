import {hasGroups,reportGroup} from "./edition-data.js";
/** @import {Item} from "./ui.js" */

export const pageSize=10;

/** @param {Item} project @param {Item} me */
export function canFollow(project,me){
  return !project.archived&&!me.demo&&["admin","editor"].includes(project.role);
}

/** @param {Item} filters @param {number} offset */
export function queueQuery(filters,offset){
  const params=new URLSearchParams({limit:String(pageSize),cursor:String(offset)});
  for(const name of ["closed","owner","edition","through"]){
    if(filters[name])params.set(name,filters[name]);
  }
  return "/decisions?"+params;
}

/** Never resolve a row against a correction, a live reading or a sorted comparison.
 * @param {Item} edition @param {Item} source */
export function capturedRow(edition,source){
  if(edition.id!==source.edition||edition.status!=="published"||!Number.isInteger(source.point))return null;
  const reading=edition.readings.find((/** @type {Item} */ r)=>r.widget===source.widget);
  const point=reading?.data.points[source.point];
  return point?{reading,point}:null;
}

/** @param {Item} reading @param {Item} point @param {boolean|null} [grouped] */
export function pointText(reading,point,grouped=hasGroups(reading)){
  const value=point.exactValue??point.value;
  const period=point.date||(reading.data.from&&reading.data.to?
    reading.data.from+" to "+reading.data.to+" (exclusive)":"Entire period");
  return [period,reportGroup(grouped,point),
    value==null?"No value":[value,reading.data.unit].filter(v=>v!=null&&v!=="").join(" ")].join(" · ");
}

/** @param {Item[]} members @param {string} id */
export function memberName(members,id){
  return id?members.find(m=>m.id===id)?.name||"Former member":"Unassigned";
}

/** Preserve an applied owner filter after removal without making that user assignable.
 * @param {Item[]} members @param {string} [selected] */
export function ownerFilters(members,selected){
  const choices=[["","All owners"],...members.map(m=>[m.id,m.name])];
  if(selected&&!members.some(m=>m.id===selected))choices.push([selected,"Former member"]);
  return choices;
}
