/** @import {Api,Item} from "./ui.js" */
import {routeNames,resolveName} from "./routes.js";
import {selectionPath} from "./selection-guard.js";
export const pageLimit=16;

/** Expand the dashboard's visible tiles in the same order as the server.
 * @param {Item[]} widgets @returns {Item[]} */
export function readingSlots(widgets){
  return widgets.flatMap(w=>w.rightAxis?[w,w.rightAxis]:[w]);
}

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
    if(key.startsWith("filter.")&&value)
      for(const item of Array.isArray(value)?value:[value])query.append(key,item);
  if(limit||count>pageLimit)query.set("start",String(offset));
  if(limit)query.set("count",String(limit));
  return path+"/pages/"+page+(preview?"/preview?":"/series?")+query;
}

/**
 * Only split refusals local to a reading. The 16-reading ceiling bounds each tree to 31 calls.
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
      if(failure.status!==422)return {failure};
      if(["too_many_points","incompatible_grain","negative_weight"].includes(failure.code)&&size>1){
        const half=Math.floor(size/2);
        const left=await read(index,half);
        if(left.failure||signal.aborted)return left;
        return {...left,...await read(index+half,size-half)};
      }
      return Object.fromEntries(widgets.slice(index,index+size).map(w=>[w.id,{failure}]));
    }
  }
  return consistent(widgets,await read(0,widgets.length),dataset);
}

/** @param {Item[]} widgets @param {Item} data @param {(w:Item)=>string} dataset */
function consistent(widgets,data,dataset){
  if(data.failure)return data;
  const stamps=new Map();
  for(const w of widgets){
    const series=data[w.id];
    if(!series||series.failure)continue;
    const id=series.sourceToken??dataset(w)??w.metricId;
    const stamp=series.generation??series.lastChangedAt??series.lastImportedAt;
    if(id&&stamps.has(id)&&stamps.get(id)!==stamp)
      return {changed:true,failure:new Error("Data changed while loading.")};
    stamps.set(id,stamp);
  }
  return data;
}

/**
 * On a visibility change, retain only readings that stayed on screen. Reload the
 * visible set together when a newly opened panel reports a different source generation.
 * @param {Item[]} slots @param {Item|undefined} previous
 * @param {(requested:Item[])=>Promise<Item>} load @param {(w:Item)=>string} dataset
 * @param {AbortSignal} signal @returns {Promise<Item>}
 */
export async function visibleReadings(slots,previous,load,dataset,signal){
  if(signal.aborted)return {};
  if(!previous||previous.failure)return load(slots);
  /** @type {Item} */
  const retained={};
  const missing=slots.filter(({id})=>{
    if(!previous[id]||previous[id].failure)return true;
    retained[id]=previous[id];
    return false;
  });
  const added=missing.length?await load(missing):{};
  if(signal.aborted)return {};
  if(added.failure)return added;
  const data=consistent(slots,{...retained,...added},dataset);
  return data.changed?load(slots):data;
}

/**
 * Hold results until all windows agree. A retry consumes fresh reads after prefetch.
 * @param {Item[]} widgets @param {(start:number,count?:number)=>Promise<Item>} request
 * @param {(widget:Item)=>string} dataset @param {AbortSignal} signal
 * @returns {Promise<Item>}
 */
export async function readPage(widgets,request,dataset,signal){
  async function attempt(){
    if(signal.aborted)return {};
    const windows=[];
    for(let start=0;start<widgets.length;start+=pageLimit){
      windows.push(readWindow(widgets.slice(start,start+pageLimit),start,request,dataset,signal));
    }
    const parts=await Promise.all(windows);
    if(signal.aborted)return {};
    const failure=parts.find(part=>part.failure&&!part.changed)??parts.find(part=>part.changed);
    if(failure)return failure;
    if(parts.length===1)return parts[0];
    return consistent(widgets,Object.assign({},...parts),dataset);
  }
  const first=await attempt();
  return first.changed?attempt():first;
}

/**
 * Each navigation owns its requests. A plain member link may start the first
 * series as soon as both the publication and the account defaults are known.
 * All personalized selections still go through the full dashboard checks.
 * @param {Api} api @param {string} route @param {AbortSignal} signal @param {Item|undefined} period
 * @param {boolean} [namedPage]
 * @param {boolean} [member] Wait for the account selection before requesting readings.
 * @param {Item|null} [state] @param {string} [hash]
 */
export function preload(api,route,signal,period,namedPage=false,member=false,
    state=globalThis.history?.state,hash=globalThis.location?.hash||""){
  const [pid,page,id,sub,extra]=route.slice(1).split("/");
  /** @type {Map<string,Promise<any> & {cancel:()=>void}>} */
  const early=new Map();
  if(signal.aborted||extra!==undefined||page!=="overview"||
    ![pid,id].every(v=>v&&/^[0-9a-f-]{36}$/i.test(v)))return early;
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
  const publication=start(path);
  const views=member?start(selectionPath(id,state)):null;
  publication.then(async board=>{
    if(signal.aborted)return;
    const pages=board.design.pages;
    const pageId=namedPage&&sub?resolveName(routeNames(pages),sub):sub;
    if(sub&&!pageId)return;
    const selected=pages.find((/** @type {Item} */ p)=>p.id===(pageId||board.design.start))||(!sub&&pages[0]);
    if(!selected||selected.sections.some((/** @type {Item} */ s)=>s.visibility||s.panel||s.year))return;
    const count=selected.sections.reduce((/** @type {number} */ n,/** @type {Item} */ s)=>
      s.widgets.reduce((/** @type {number} */ total,/** @type {Item} */ w)=>total+(w.rightAxis?1:0),
        n+s.widgets.length),0);
    // Load only when this page needs the group renderer. An interrupted download is
    // handled by the widget after data arrival, so its values remain available.
    if(selected.sections.some((/** @type {Item} */ section)=>section.widgets.some(
      (/** @type {Item} */ widget)=>["bar","line"].includes(widget.type)&&
        ["hour","total"].includes(widget.interval))))
      import("./chart-engine.js").catch(()=>{});
    if(!count||state?.detail||hash.startsWith("#view="))return;
    if(views){
      if(period||state?.reloadPeriod||state?.selectionScope||state?.usePublished)return;
      const defaults=await views;
      if(signal.aborted||!Array.isArray(defaults)||
        defaults.some(v=>v.default&&v.page===selected.id))return;
    }
    start(seriesPath(path,selected.id,period||defaultPeriod(board.design),board.revision,count,0));
  }).catch(()=>{}); // The normal navigation displays errors from the same promise.
  start("/metrics?dashboard="+id+"&limit=200&cursor=0");
  return early;
}
