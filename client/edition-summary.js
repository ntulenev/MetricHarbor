import {html} from "./ui.js";
/** @typedef {ReturnType<typeof import("./edition-compare.js").evidence>} Evidence */

const categories=["Changed","Added","Missing","Unpaired","Unchanged"];

/** @param {Evidence[]} items @param {((id:string,index:number)=>void)} [jump] */
export function changeSummary(items,jump){
  const kpis=items.filter(item=>item.kpi);
  const links=items.filter(item=>!item.kpi&&categories.slice(0,-1).some(key=>item.counts.has(key)));
  /** @param {Evidence} item @param {number} index @param {unknown} content */
  const action=(item,index,content)=>jump?
    html`<button @click=${()=>jump(item.widget,index)}>${content}</button>`:content;
  return html`<section class="change-summary" aria-label="Change summary">
    <h3>Change summary</h3>
    <div class="change-counts">${categories.map(key=>html`<span>
      <b>${items.reduce((sum,item)=>sum+(item.counts.get(key)?.count||0),0)}</b> ${key.toLowerCase()}
    </span>`)}</div>
    ${kpis.length?html`<div class="change-kpis">${kpis.map(item=>{
      const k=item.kpi;
      return k?html`<div>
        <strong>${action(item,0,item.title)}</strong>
        <div>${k.before} → ${k.after} ${k.unit}</div>
        <b>${k.delta}${k.relative==null?"":" ("+k.relative+"%)"}</b>
        ${k.crossing?html`<strong class="change-goal">${k.crossing}</strong>`:""}
      </div>`:"";
    })}</div>`:""}
    ${links.map(item=>html`<div class="change-links">
      <strong>${item.title}</strong>
      ${categories.slice(0,-1).map(key=>{
        const part=item.counts.get(key);
        return part?action(item,part.index,part.count+" "+key.toLowerCase()):"";
      })}
    </div>`)}
    ${jump&&(links.length||kpis.length)?html`<small>Select a KPI or count to inspect its first matching row.</small>`:""}
  </section>`;
}
