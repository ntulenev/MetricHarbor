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
 * @param {number} revision @param {number} count @param {number} offset
 * @param {number} [limit] @param {boolean} [preview] */
export function seriesPath(path,page,period,revision,count,offset,limit,preview=false) {
  const query=new URLSearchParams({from:period.from,to:period.to});
  if(!preview)query.set("publication",String(revision));
  for(const [key,value] of Object.entries(period))
    if(key.startsWith("filter.")&&value)query.set(key,value);
  if(limit||count>pageLimit)query.set("start",String(offset));
  if(limit)query.set("count",String(limit));
  return path+"/pages/"+page+(preview?"/preview?":"/series?")+query;
}

/**
 * Split only oversized batches. A refusal for one half must not hide a successful sibling.
 * @param {Item[]} widgets @param {number} offset
 * @param {(start:number,count?:number)=>Promise<Item>} request
 * @param {(widget:Item)=>string} dataset @param {AbortSignal} signal
 */
export async function readWindow(widgets,offset,request,dataset,signal){
  /** @param {number} index @param {number} size @returns {Promise<Item>} */
  async function read(index,size){
    if(signal.aborted)return {};
    try{
      return await request(offset+index,size===widgets.length?undefined:size);
    }catch(error){
      const failure=/** @type {Item} */(error);
      if(failure.status===422&&failure.code==="too_many_points"&&size>1){
        const half=Math.floor(size/2);
        const left=await read(index,half);
        return {...left,...await read(index+half,size-half)};
      }
      return Object.fromEntries(widgets.slice(index,index+size).map(w=>[w.id,{failure}]));
    }
  }
  const data=await read(0,widgets.length);
  const stamps=new Map();
  for(const w of widgets){
    const series=data[w.id];
    if(!series||series.failure)continue;
    const id=dataset(w);
    const stamp=series.lastChangedAt??series.lastImportedAt;
    if(id&&stamps.has(id)&&stamps.get(id)!==stamp)
      return {failure:new Error("Data changed while loading. Refresh the dashboard.")};
    stamps.set(id,stamp);
  }
  return data;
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
    // Load only when this page needs the group renderer. An interrupted download is
    // handled by the widget after data arrival, so its values remain available.
    if(selected.sections.some((/** @type {Item} */ section)=>section.widgets.some(
      (/** @type {Item} */ widget)=>["bar","line"].includes(widget.type)&&
        (widget.groupBy||["hour","total"].includes(widget.interval)))))
      import("./chart-engine.js").catch(()=>{});
  }).catch(()=>{}); // The normal navigation displays errors from the same promise.
  start("/metrics?dashboard="+id+"&limit=200&cursor=0");
  return early;
}
