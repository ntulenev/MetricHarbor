/** @import {Item} from "./ui.js" */

/** @param {Item[]} markers @param {Item[]} slots */
export function relevant(markers,slots){
  const pins=new Set(slots.map(w=>w.metricId+"/"+w.metricVersion));
  return markers.filter(m=>pins.has(m.metric+"/"+m.version));
}

/** @param {Item} widget @param {Item[]} markers */
export function monitored(widget,markers){
  const entries=relevant(markers,[widget,...(widget.rightAxis?[widget.rightAxis]:[])]);
  if(!entries.length)return widget;
  const events=entries.filter(m=>m.kind!=="active").map(m=>({
    from:m.day,kind:"Alert",title:m.severity+" · "+(m.kind==="resolve"?"resolved":m.kind),
    text:"All groups · daily metric v"+m.version
  }));
  return {...widget,incidents:entries.filter(m=>m.kind==="active"),
    annotations:[...(widget.annotations||[]),...events]};
}
