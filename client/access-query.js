import {previewQuery} from "./filter-values.js";
/** @import {Item} from "./ui.js" */

/** Prepare a pair of read requests. No credentials or client identity belong in a query.
 * @param {string} projectId @param {Item} metric @param {Item} range @param {Map<string,string[]>} pending */
export function accessQuery(projectId,metric,range,pending){
  const {from,to}=range;
  if(!from||!to||from>=to)throw Error("Choose a start date before the exclusive end date.");
  const filters=new Map();
  for(const [name,values] of pending){
    const key=name.slice("filter.".length);
    if(!name.startsWith("filter.")||!metric.dimensions.includes(key))throw Error("Unknown filter.");
    if(values.length)filters.set(key,values.length===1?values[0]:[...values]);
  }
  const path=previewQuery(metric,{from,to},pending);
  const rest="/api/v1/projects/"+encodeURIComponent(projectId)+path;
  const tool={name:"query_metric",arguments:{
    projectId,metricKey:metric.key,version:metric.version,interval:"total",from,to,
    ...(filters.size?{filters:Object.fromEntries(filters)}:{})
  }};
  return {path,rest,tool};
}

/** @param {Item[]} grants @param {string} dataset @param {number} [now] */
export function scopedGrants(grants,dataset,now=Date.now()){
  const active=grants.filter(g=>!g.revoked&&Date.parse(g.expires)>now&&g.datasets.includes(dataset));
  return ["viewer","writer"].map(profile=>active.filter(g=>g.profile===profile).map(g=>g.subject));
}
