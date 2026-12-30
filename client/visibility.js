/** @import {Item} from "./ui.js" */

/** @param {Item} section @param {string} selected @returns {Item[]} */
export function panelWidgets(section,selected){
  /** @type {Item[]} */
  const widgets=section.widgets;
  if(!section.panel||section.panel.mode)return widgets;
  const tabs=widgets.filter(w=>w.tab);
  const anchor=[...tabs].sort((a,b)=>a.layout.y-b.layout.y||a.layout.x-b.layout.x)[0];
  const current=tabs.find(w=>w.id===selected)||tabs.find(w=>w.tab===section.panel.defaultTab)||anchor;
  return widgets.flatMap(w=>!w.tab?[w]:w===current?[{...w,layout:anchor.layout}]:[]);
}

/** @param {string} key @param {string} fallback @param {boolean} preview */
export function sessionChoice(key,fallback,preview){
  try{return (!preview&&sessionStorage.getItem(key))||fallback;}catch{return fallback;}
}

/** @param {string} key @param {string} value @param {boolean} preview */
export function rememberChoice(key,value,preview){
  try{if(!preview)sessionStorage.setItem(key,value);}catch{/* Session storage is optional. */}
}

/** @param {Item[]} all @param {Item[]} visible
 * @param {(offset:number,count?:number)=>Promise<Item>} request */
export function visibleRequest(all,visible,request){
  if(all.length===visible.length)return request;
  const positions=new Map(all.map((slot,i)=>[slot.id,i]));
  /** @param {number} offset @param {number} [count] */
  return async(offset,count=16)=>{
    const part=visible.slice(offset,offset+count);
    /** @type {{start:number,size:number}[]} */
    const spans=[];
    for(const slot of part){
      const start=positions.get(slot.id);
      if(start==null)throw Error("Unknown reading");
      const prev=spans.at(-1);
      if(prev&&prev.start+prev.size===start)prev.size++;
      else spans.push({start,size:1});
    }
    const data={};
    // Bound disjoint reads per window without requesting hidden data.
    const parallel=2;
    for(let i=0;i<spans.length;i+=parallel){
      const parts=await Promise.all(spans.slice(i,i+parallel).map(s=>request(s.start,s.size)));
      for(const part of parts)Object.assign(data,part);
    }
    return data;
  };
}

/** @param {Item[]} sections @param {number|undefined} year @param {Item[]} visible @param {boolean} hidden */
export function exportWidgets(sections,year,visible,hidden){
  return hidden?sections.filter(s=>!s.year||s.year===year).flatMap(s=>s.widgets):visible;
}
