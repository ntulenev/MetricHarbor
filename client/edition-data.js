/** @import {Item} from "./ui.js" */

/** @param {string} dashboard @param {string} page @param {number} publication
 * @param {Item} period @param {string} [previous] */
export function captureQuery(dashboard,page,publication,period,previous){
  const search=new URLSearchParams({dashboard,page,publication:String(publication),
    from:period.from,to:period.to});
  if(previous)search.set("previous",previous);
  for(const [key,value] of Object.entries(period))
    if(key.startsWith("filter.")&&value)
      for(const item of Array.isArray(value)?value:[value])search.append(key,item);
  return search.toString();
}

/** @param {Item} edition */
export function revisionQuery(edition){
  const selection=edition.selection;
  /** @type {Item} */
  const period={from:selection.from,to:selection.to};
  for(const [key,value] of Object.entries({...selection.filters,...selection.anyOf}))
    period["filter."+key]=value;
  return captureQuery(edition.dashboard,edition.page,edition.publication,period,edition.id);
}

/** @param {Item} edition @param {boolean} live */
export function reportRows(edition,live){
  /** @type {unknown[][]} */
  const rows=[["Source","Captured UTC","Edition","Page","Publication","Widget","Metric","Version",
    "From","Until exclusive","Time zone","Interval","Filters","Group","Period","Exact value","Unit",
    "Last delivery","Stale"]];
  for(const {title,data} of edition.readings){
    const filters=JSON.stringify({...data.filters,...data.anyOf});
    for(const point of data.points.length?data.points:[{}]){
      rows.push([live?"Live now":"As reviewed",edition.capturedAt,edition.id,edition.title,
        edition.publication,title,data.metricKey,data.version,data.from,data.to,data.timeZone,
        data.interval,filters,point.group,point.date,point.exactValue,data.unit,data.lastImportedAt,data.stale]);
    }
  }
  return rows;
}
