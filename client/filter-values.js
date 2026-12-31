/** @import {Api,Item} from "./ui.js" */
export const selectionLimit=50;
export const resultLimit=200;
const choiceBatchSize=4;

/** @param {string|string[]|undefined} value */
export function asList(value){
  return Array.isArray(value)?value:value?[value]:[];
}

/** @param {string|string[]} value */
export function describe(value){
  const list=asList(value);
  return list.length>3?list.length+" selected":list.join(" or ");
}

/** @param {Map<string,Item>} bindings */
export function labelFilters(bindings){
  const fields=[...bindings.values()];
  for(const field of fields){
    const peers=fields.filter(other=>other.name===field.name);
    const same=peers.filter(other=>other.source===field.source);
    field.label=field.name+(peers.length>1?" · "+field.source:"")+
      (same.length>1?" ("+(same.indexOf(field)+1)+")":"");
  }
}

/** @param {Set<string>} choices @param {Set<string>} selected @param {string} query */
export function matchingOptions(choices,selected,query){
  const term=query.toLowerCase();
  const matches=[...new Set([...selected,...choices])].filter(v=>v.toLowerCase().includes(term));
  const options=matches.slice(0,resultLimit);
  const custom=!!query&&!choices.has(query)&&!selected.has(query);
  if(custom)options.push(query);
  return {options,custom,truncated:matches.length>resultLimit};
}

/** Coalesce only dimensions with the same key, type, permitted values and current selection.
 * @param {Map<string,Item>} fields @param {Item} period @param {boolean} sync */
export function filterGroups(fields,period,sync){
  /** @type {Map<string,Item>} */
  const result=new Map(), first=new Map();
  for(const [id,f] of fields){
    const signature=JSON.stringify([f.key,f.type,f.enumerated?[...f.choices].sort():null,
      asList(period["filter."+id]).slice().sort()]);
    const primary=sync&&first.get(signature);
    if(primary){
      primary.ids.push(id);
      primary.sources.push(f);
      f.choices=primary.choices;
    }else{
      const group={...f,ids:[id],sources:[f]};
      result.set(id,group);
      first.set(signature,group);
    }
  }
  labelFilters(result);
  return result;
}

/** Load grouped labels through the same versioned metric query available to this viewer.
 * @param {Api} api @param {Item} binding @param {string} from @param {string} to
 * @param {AbortSignal} signal @returns {Promise<string[]>} */
export async function observedValues(api,binding,from,to,signal){
  if(binding.publicChoices){
    const sources=[...binding.publicChoices.values()];
    const names=new Set();
    for(let i=0;i<sources.length;i+=choiceBatchSize){
      signal.throwIfAborted();
      const batch=sources.slice(i,i+choiceBatchSize);
      const results=await Promise.all(batch.map(source=>{
        const dates=new URLSearchParams({from:source.from||from,to:source.to||to});
        return api(source.path+"&"+dates,"GET",undefined,undefined,signal);
      }));
      for(const row of results)for(const name of row)names.add(name);
    }
    return [...names];
  }
  const query=new URLSearchParams({from,to,interval:"total",groupBy:binding.key,version:String(binding.version)});
  const data=await api("/metrics/"+encodeURIComponent(binding.metric)+"/values?"+query,"GET",undefined,undefined,signal);
  return data.points.map((/** @type {Item} */ p)=>p.group).filter(Boolean);
}

/** @param {Item} metric @param {Item} range @param {Map<string,string[]>} pending @param {Item} [widget] */
export function previewQuery(metric,range,pending,widget){
  const query=new URLSearchParams({from:String(range.from),to:String(range.to),
    version:String(metric.version),interval:widget?.interval||"total"});
  if(widget?.groupBy)query.set("groupBy",widget.groupBy);
  for(const [key,selected] of pending)for(const value of selected)query.append(key,value);
  return "/metrics/"+encodeURIComponent(metric.key)+"/values?"+query;
}
