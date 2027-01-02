/** @import {Item} from "./ui.js" */
const maxSize=8192;

/** @param {Item} period @param {string} page @param {number} [publication] */
export function fragment(period,page,publication){
  const payload=Object.fromEntries(Object.entries(period).filter(([key,value])=>
    key==="from"||key==="to"||key.startsWith("filter.")&&value&&value.length));
  const result="#view="+encodeURIComponent(JSON.stringify({page,period:payload,publication}));
  if(result.length>maxSize)throw Error("Select fewer values to share a link.");
  return result;
}

/** @param {string} hash @param {string} page @param {Map<string,Item>} fields @param {number} [publication] */
export function restoreFilters(hash,page,fields,publication){
  if(!hash.startsWith("#view=")||hash.length>maxSize)return null;
  try{
    const view=JSON.parse(decodeURIComponent(hash.slice(6)));
    if(view.page!==page||view.publication!==undefined&&view.publication!==publication)return null;
    const {from,to}=view.period;
    if(![from,to].every(d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&
      !d.startsWith("0000")&&new Date(d).toISOString().slice(0,10)===d)||
      to<=from||Date.parse(to)-Date.parse(from)>731*86400000)return null;
    /** @type {Item} */
    const result={from,to};
    for(const [key,value] of Object.entries(view.period)){
      if(key==="from"||key==="to")continue;
      if(!key.startsWith("filter.")||!fields.has(key.slice(7)))return null;
      const field=fields.get(key.slice(7));
      const list=Array.isArray(value)?value:[value];
      if(field?.enumerated&&list.some(v=>!field.choices.has(v)))return null;
      if(!list.length||list.length>50||new Set(list).size!==list.length||
        list.some(v=>typeof v!=="string"||!v.trim()||v.length>256||/[\u0000-\u001f]/.test(v)))return null;
      result[key]=value;
    }
    return result;
  }catch{return null;}
}

/** @param {Map<string,Item>} bindings @param {Item} period @param {Item} widget
 * @param {Item} metric @param {Item} point @param {Item} range */
export function crossFilter(bindings,period,widget,metric,point,range){
  const next={...period};
  if(point.date&&!widget.from&&widget.interval!=="hour"&&!widget.wholeMonths&&
    range.from>=period.from&&range.to<=period.to&&range.from<range.to){
    next.from=range.from;
    next.to=range.to;
  }
  const id=metric.schema.fields.find((/** @type {Item} */ f)=>f.key===widget.groupBy)?.id;
  if(id&&point.group){
    for(const field of bindings.values())if(field.ids.includes(id))
      for(const key of field.ids)next["filter."+key]=point.group;
  }
  return JSON.stringify(period)===JSON.stringify(next)?null:next;
}

/** @param {Item} data @param {Item} metric @param {Item} widget */
export function highlightKey(data,metric,widget){
  if(data.interval!=="total")return data.interval+"/"+data.timeZone;
  const field=metric.schema.fields.find((/** @type {Item} */ f)=>f.key===widget.groupBy);
  return field?"group/"+field.id:null;
}

const pendingView="metric-harbor.pending-view";
const loginWindow=10*60*1000;

/** Keep the fragment out of login requests. Use only this tab and only for the sign-in round trip.
 * @param {Storage} storage @param {string} path @param {string} hash @param {number} now */
export function rememberLink(storage,path,hash,now){
  storage.removeItem(pendingView);
  if(!hash.startsWith("#view=")||hash.length>maxSize)return;
  storage.setItem(pendingView,JSON.stringify({path,hash,now}));
}

/** @param {Storage} storage @param {string} path @param {number} now */
export function consumeLink(storage,path,now){
  const saved=storage.getItem(pendingView);
  if(!saved)return "";
  storage.removeItem(pendingView);
  try{
    const view=JSON.parse(saved);
    const age=now-view.now;
    if(path===view.path&&age>=0&&age<loginWindow&&typeof view.hash==="string"&&
      view.hash.startsWith("#view=")&&view.hash.length<=maxSize)return view.hash;
  }catch{ /* Ignore stale browser state. */ }
  return "";
}
