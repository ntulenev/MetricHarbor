/** @import {Item} from "./ui.js" */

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
    for(const span of spans)Object.assign(data,await request(span.start,span.size));
    return data;
  };
}
