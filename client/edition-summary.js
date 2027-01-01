import {html} from "./ui.js";
/** @typedef {ReturnType<typeof import("./edition-compare.js").evidence>} Evidence */

const categories=["Changed","Added","Missing","Unpaired","Unchanged"];

/** @param {Evidence[]} items @param {((id:string,index:number)=>void)} [jump] */
export function changeSummary(items,jump){
  // Only consecutive KPI cards share a grid. Keep charts in their published position.
  /** @type {Evidence[][]} */
  const groups=[];
  for(const item of items){
    if(!item.kpi&&!categories.slice(0,-1).some(key=>item.counts.has(key)))continue;
    const last=groups.at(-1);
    if(item.kpi&&last?.[0].kpi)last.push(item);
    else groups.push([item]);
  }
  /** @param {Evidence} item @param {number} index @param {unknown} content */
  const action=(item,index,content)=>jump?
    html`<button aria-label=${!item.kpi&&items.length>1?item.title+" · "+content:undefined}
      @click=${()=>jump(item.widget,index)}>${content}</button>`:html`<span>${content} </span>`;
  return html`<section class="change-summary" aria-label="Change summary">
    <h3>Change summary</h3>
    <div class="change-counts">${categories.map(key=>html`<span>
      <b>${items.reduce((sum,item)=>sum+(item.counts.get(key)?.count||0),0)}</b> ${key.toLowerCase()}
    </span>`)}</div>
    ${groups.map(group=>{
      const item=group[0];
      if(!item.kpi)return html`<div class="change-links" role="group" aria-label=${item.title}>
        <strong>${item.title}</strong>
        ${categories.slice(0,-1).map(key=>{
          const part=item.counts.get(key);
          return part?action(item,part.index,part.count+" "+key.toLowerCase()):"";
        })}
      </div>`;
      return html`<div class="change-kpis">${group.map(item=>{
        const k=item.kpi;
        return k?html`<div>
          <strong>${action(item,0,item.title)}</strong>
          <div>${k.before} → ${k.after} ${k.unit}</div>
          <b>${k.delta}${k.relative==null?"":" ("+k.relative+"%)"}</b>
          ${k.crossing?html`<span class="change-goal"><b>${k.crossing}</b> · ${k.goal.direction==="atMost"?"≤":"≥"} ${k.goal.target} ${k.unit}</span>`:""}
        </div>`:"";
      })}</div>`;
    })}
    ${jump&&groups.length?html`<small>Select an underlined value or KPI to inspect the first matching row.</small>`:""}
  </section>`;
}
