import {download} from "./csv.js";
/** @import {Item} from "./ui.js" */

/** @param {Item[]} widgets @param {Item} results @param {number} revision */
export function exportReport(widgets,results,revision){
  /** @type {unknown[][]} */
  const rows=[["Revision","Widget","Tab","Metric","Version","From","Until exclusive","Time zone","Filters",
    "Period","Group","Unit","Exact value","Numerator","Denominator"]];
  if(results.failure)throw results.failure;
  for(const w of widgets){
    for(const slot of w.rightAxis?[w,w.rightAxis]:[w]){
      const data=results[slot.id];
      if(!data?.points)throw Error("A reading is unavailable. Refresh before exporting.");
      const filters=JSON.stringify({...data.filters,...data.anyOf});
      for(const p of data.points)rows.push([revision,w.title,w.tab,slot.metricId,slot.metricVersion,
        data.from,data.to,data.timeZone,filters,p.date,p.group,data.unit,p.exactValue??p.value,
        p.rate?.numerator,p.rate?.denominator]);
    }
  }
  download("report.csv",rows);
}
