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

/** Start optional context independently of protected board and series requests.
 * @param {()=>Promise<Item[]>} request @param {AbortSignal} signal
 * @param {(value:Item[]|null)=>void} update @param {(error:unknown)=>void} deny */
export function watchMarkers(request,signal,update,deny){
  return request().then(items=>{
    if(!signal.aborted)update(items);
  },error=>{
    if(signal.aborted)return;
    if([401,403].includes(error?.status))deny(error);
    else update(null);
  });
}
