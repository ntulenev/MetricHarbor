import {groupState} from "./series.js";
import {pointGoal} from "./goals.js";
/** @import {Item} from "./ui.js" */

/** @param {Item} data */
export function constraints(data){
  /** @param {Item} values */
  const label=values=>Object.entries(values||{}).map(([k,v])=>k+" = "+JSON.stringify(v)).join(", ")||"All";
  return "Page · "+label({...data.pageFilters,...data.pageAnyOf})+" | Widget · "+label(data.localFilters)+
    " | Result · "+(data.emptyIntersection?"No intersection":label({...data.filters,...data.anyOf}));
}

/** Use the same projection in visitor approval and the actual download.
 * @param {string} project @param {string} dashboard @param {number} revision
 * @param {Item} w @param {Item} m @param {Item} data @param {number} [limit] */
export function metricRows(project,dashboard,revision,w,m,data,limit){
  const points=/** @type {Item[]} */(data.points).slice(0,limit);
  const filters=constraints(data);
  const measure=m.name||w.title;
  const zone=m.schema?.timeZone||"UTC";
  /** @param {Item} previous */
  function previousColumns(previous){
    return previous?[previous.from,previous.to,previous.exactValue,previous.change,
      previous.percentagePoints?"pp":data.unit,previous.relativePercent,previous.missingSummand?"Yes":""]:[];
  }
  return [
      ["Project","Dashboard","Revision","Widget","Metric","Version","From","Until","Time zone","Filters","Page filters","Local filters","Effective filters","Conflict",
        ...(w.analysis?["Time analysis"]:[]),"Period","Group","Missing group","Group state","Unit","Exact value","Last delivery","Last change",...(data.goal?["Direction","Target","Target status","Actual − target"]:[]),
        ...(data.previous||points[0]?.previous?["Previous from","Previous until","Previous value","Change","Change unit","Relative percent","Previous partial sum"]:[]),
        ...(points[0]?.rate?["Numerator","Denominator","Excluded pairs"]:[]),"Partial sum"],
      ...points.map(p=>[project,dashboard,revision,w.title,measure,w.metricVersion,data.from,data.to,zone,filters,
        JSON.stringify({...data.pageFilters,...data.pageAnyOf}),JSON.stringify(data.localFilters||{}),
        JSON.stringify({...data.filters,...data.anyOf}),data.emptyIntersection,
        ...(w.analysis?[JSON.stringify(w.analysis)]:[]),p.date||"Total",p.group,w.groupBy&&p.group==null?"Yes":"No",
        groupState(w.groupBy,p.group),data.unit,p.exactValue??p.value,
        data.lastImportedAt,data.lastChangedAt,...(data.goal?[data.goal.direction,data.goal.target,...pointGoal(data.goal,p.exactValue,data.unit,p.missingSummand).slice(1)]:[]),
        ...previousColumns(p.previous??data.previous),
        ...(p.rate?[p.rate.numerator,p.rate.denominator,p.rate.excluded]:[]),p.missingSummand?"Yes":""])
  ];
}
