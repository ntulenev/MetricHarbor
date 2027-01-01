/** @import {Item} from "./ui.js" */

/** @param {Item} a @param {Item} b */
export function gridOrder(a,b){
  return a.presentation.sectionIndex-b.presentation.sectionIndex||
    a.layout.y-b.layout.y||a.layout.x-b.layout.x;
}

/** @param {Item} data */
export function filters(data){
  return Object.entries({...data.filters,...data.anyOf})
    .map(([key,v])=>key+" = "+(Array.isArray(v)?v.join(" or "):v)).join(" · ");
}

/** Project the saved layout into a linear reading order. Panel members stay together
 * in their original tab order at the first occupied grid position.
 * @param {Item[]} items */
export function readingOrder(items){
  if(items.some(item=>!item.presentation||!item.layout))return items;
  const sorted=items.slice().sort(gridOrder);
  const seen=new Set();
  return sorted.flatMap(item=>{
    const section=item.presentation.sectionIndex;
    if(!item.presentation.tab)return [item];
    if(seen.has(section))return [];
    seen.add(section);
    return items.filter(row=>row.presentation.sectionIndex===section&&row.presentation.tab);
  });
}

/** Add context only to ambiguous titles. Keep the saved label and widget ID intact.
 * @param {Item[]} items */
export function reviewReadings(items){
  const ordered=readingOrder(items);
  const labels=ordered.map(item=>{
    if(!ordered.some(other=>other!==item&&other.title===item.title))return item.title;
    const p=item.presentation;
    return [...new Set([p?.sectionName,p?.panel?.title,p?.tab,item.title].filter(Boolean))].join(" · ");
  });
  const detailed=labels.map((label,i)=>{
    if(labels.indexOf(label)===labels.lastIndexOf(label))return label;
    return [label,filters(ordered[i].data)].filter(Boolean).join(" · ");
  });
  return ordered.map((item,i)=>{
    const label=detailed[i];
    const duplicate=detailed.indexOf(label)!==detailed.lastIndexOf(label);
    const title=duplicate?label+" · Widget "+(i+1):label;
    return title===item.title?item:{...item,reviewTitle:title};
  });
}
