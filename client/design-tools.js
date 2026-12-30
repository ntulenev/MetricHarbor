/** @import {Item} from "./ui.js" */

/** @param {Item} initial */
export function editHistory(initial){
  const entries=[JSON.stringify(initial)];
  let index=0;
  return {
    /** @param {Item} design */
    checkpoint(design){
      const next=JSON.stringify(design);
      if(next===entries[index])return;
      entries.splice(index+1);
      entries.push(next);
      if(entries.length>31)entries.shift();
      index=entries.length-1;
    },
    /** @param {number} delta */
    restore(delta){
      if(Math.abs(delta)!==1||!entries[index+delta])return null;
      index+=delta;
      return JSON.parse(entries[index]);
    },
    canUndo:()=>index>0,
    canRedo:()=>index<entries.length-1,
  };
}

/** @param {Item[]} sections @param {()=>string} uid */
export function copySections(sections,uid){
  const copy=structuredClone(sections);
  const ids=new Map();
  for(const section of copy){
    section.id=uid();
    for(const w of section.widgets){
      ids.set(w.id,uid());
      w.id=ids.get(w.id);
      if(w.rightAxis)w.rightAxis.id=uid();
    }
  }
  for(const section of copy){
    for(const w of section.widgets)if(ids.has(w.record))w.record=ids.get(w.record);
  }
  return copy;
}

/** @param {Item} widget @param {()=>string} uid @param {number} y */
export function fromPreset(widget,uid,y){
  const w=structuredClone(widget);
  w.id=uid();
  if(w.rightAxis)w.rightAxis.id=uid();
  w.record=null;
  w.tab=null;
  w.layout={...w.layout,x:0,y};
  return w;
}

/** Preserve reading order and dimensions. Compute all placements before mutating.
 * @param {Item[]} widgets */
export function align(widgets){
  let x=0,y=0,height=0;
  const ordered=[...widgets].sort((a,b)=>a.layout.y-b.layout.y||a.layout.x-b.layout.x);
  const layouts=ordered.map(({layout})=>{
    if(x+layout.width>12){y+=height;x=0;height=0;}
    const next={...layout,x,y};
    height=Math.max(height,layout.height);
    x+=layout.width;
    return next;
  });
  if(y>1000)throw Error("Reduce section height before aligning.");
  ordered.forEach((widget,i)=>widget.layout=layouts[i]);
}
