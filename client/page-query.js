/** @import {Api,Item} from "./ui.js" */
export const pageLimit=16;

/** @param {Item} design */
export function defaultPeriod(design) {
  const now=Date.now();
  /** @param {number} offset */
  const day=offset=>new Date(now+offset*86400000).toISOString().slice(0,10);
  return {from:design.from||day(-29),to:design.to||day(1)};
}

/** @param {string} path @param {string} page @param {Item} period
 * @param {number} revision @param {number} count @param {number} offset */
export function seriesPath(path,page,period,revision,count,offset) {
  const query=new URLSearchParams({from:period.from,to:period.to,publication:String(revision)});
  for(const [key,value] of Object.entries(period))
    if(key.startsWith("filter.")&&value)query.set(key,value);
  return path+"/pages/"+page+"/series?"+query+(count>pageLimit?"&start="+offset:"");
}

/**
 * Each navigation owns its requests. As soon as the server confirms the publication,
 * start its first series request while the account and metric metadata are in flight.
 * @param {Api} api @param {string} route @param {AbortSignal} signal @param {Item|undefined} period
 */
export function preload(api,route,signal,period){
  const [pid,page,id,sub]=route.slice(1).split("/");
  /** @type {Map<string,Promise<any> & {cancel:()=>void}>} */
  const early=new Map();
  if(page!=="overview"||![pid,id].every(v=>v&&/^[0-9a-f-]{36}$/i.test(v)))return early;
  /** @param {string} path */
  function start(path){
    const controller=new AbortController();
    const request=api("/projects/"+pid+path,"GET",undefined,undefined,AbortSignal.any([signal,controller.signal]));
    const value=Object.assign(request,{cancel:()=>controller.abort()});
    value.catch(()=>{});
    early.set(path,value);
    return value;
  }
  const path="/dashboards/"+id;
  start(path).then(board=>{
    if(signal.aborted)return;
    const pages=board.design.pages;
    const selected=pages.find((/** @type {Item} */ p)=>p.id===(sub||board.design.start))||(!sub&&pages[0]);
    if(!selected)return;
    const count=selected.sections.reduce((/** @type {number} */ n,/** @type {Item} */ s)=>n+s.widgets.length,0);
    if(count)start(seriesPath(path,selected.id,period||defaultPeriod(board.design),board.revision,count,0));
  }).catch(()=>{}); // The normal navigation displays errors from the same promise.
  start("/metrics?dashboard="+id+"&limit=200&cursor=0");
  return early;
}
