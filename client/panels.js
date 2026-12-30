import {html,field} from "./ui.js";
import {storyDialog} from "./story-dialog.js";
/** @import {Item} from "./ui.js" */

/** @param {Item} s @param {AbortSignal} signal @param {()=>void} changed */
export function panelEditor(s,signal,changed){
  /** @type {Item[]} */
  const charts=s.widgets.filter((/** @type {Item} */ w)=>!["table","kpi"].includes(w.type));
  if(!s.panel&&charts.length<2)return "";
  function edit(){
    storyDialog("Combine charts",html`
      ${field("Panel heading","heading",s.panel?.title||s.name)}
      ${field("Help text","help",s.panel?.help||"","text",false)}
      <label>Presentation<select name="mode">
        <option value="">Tabs</option>
        ${[["matrix","Comparison matrix"],["grouped","Grouped bars"],["stack","Stacked categories"]].map(
          ([key,name])=>html`<option value=${key} .selected=${s.panel?.mode===key}>${name}</option>`)}
      </select></label>
      <label><input type="checkbox" name="totals" .checked=${!!s.panel?.totals}> Sum matrix columns</label>
      <p>Use column sums only for additive readings. Use grouped totals or ungrouped time bars with matching dates. Use the same unit for bars.</p>
      <p>Check at least two charts. They share the topmost selected chart’s position. Give each a label, order and one default.</p>
      ${charts.map((w,i)=>html`<fieldset><legend>${w.title}</legend><div class="row">
        <label><input type="checkbox" name=${"use"+i} .checked=${s.panel?!!w.tab:true}> Include</label>
        <label>Tab label<input name=${"label"+i} maxlength="160" .value=${w.tab||w.title}></label>
        <label>Order<input type="number" min="1" name=${"order"+i} .value=${String(i+1)}></label>
        <label><input type="radio" name="start" value=${i}
          .checked=${s.panel?w.tab===s.panel.defaultTab:i===0}> Default</label>
      </div></fieldset>`)}`,signal,data=>{
      const chosen=charts.map((w,i)=>({w,i,name:data["label"+i].trim(),order:Number(data["order"+i])}))
        .filter(t=>data["use"+t.i]).sort((a,b)=>a.order-b.order);
      const start=chosen.find(t=>String(t.i)===data.start);
      if(!start||chosen.length<2||chosen.some(t=>!t.name)||!data.heading.trim()||
        new Set(chosen.map(t=>t.name.toLowerCase())).size!==chosen.length)
        throw Error("Select at least two charts with distinct labels and choose a default among them.");
      if(data.mode&&chosen.some(({w})=>w.analysis))
        throw Error("Remove time analysis and reporting calendars before combining charts.");
      if(data.mode&&chosen.some(({w})=>w.type!=="bar"||(w.interval==="total")!==!!w.groupBy||w.interval!==chosen[0].w.interval||w.detail||w.record||w.showGoal))
        throw Error("Choose matching bars without targets or links.");
      for(const w of s.widgets)w.tab=null;
      for(const t of chosen)t.w.tab=t.name;
      let next=0;
      s.widgets=s.widgets.map((/** @type {Item} */ w)=>w.tab?chosen[next++].w:w);
      s.panel={mode:data.mode||null,totals:data.mode==="matrix"&&!!data.totals,title:data.heading.trim(),help:data.help.trim()||null,defaultTab:start.name};
      changed();
    },null);
  }
  return html`<button @click=${edit}>${s.panel?"Edit tabs":"Group as tabs"}</button>
    ${s.panel?html`<button @click=${()=>{s.panel=null;for(const w of s.widgets)w.tab=null;changed();}}>Ungroup</button>`:""}`;
}

/** @param {Item} s @param {Item} active @param {(value:string)=>void} change */
export function panelBar(s,active,change){
  /** @type {Item[]} */
  const tabs=s.widgets.filter((/** @type {Item} */ w)=>w.tab);
  /** @param {Item} w */
  function activate(w){
    if(w.id===active.id)return;
    const top=document.getElementById("panel-"+s.id)?.getBoundingClientRect().top;
    change(w.id);
    const el=document.getElementById("tab-"+w.id);
    el?.focus({preventScroll:true});
    const after=document.getElementById("panel-"+s.id)?.getBoundingClientRect().top;
    if(top!=null&&after!=null)window.scrollBy(0,after-top);
  }
  return html`<div class="panel-tabs" role="tablist" aria-label=${s.panel.title}>
    ${tabs.map((w,i)=>html`<button role="tab" id=${"tab-"+w.id} aria-controls=${"panel-"+s.id}
      aria-selected=${active.id===w.id} tabindex=${active.id===w.id?0:-1}
      @click=${()=>activate(w)} @keydown=${(/** @type {KeyboardEvent} */e)=>{
        const index=new Map([["ArrowLeft",i-1],["ArrowRight",i+1],["Home",0],["End",tabs.length-1]]).get(e.key);
        if(index==null)return;
        e.preventDefault();activate(tabs[(index+tabs.length)%tabs.length]);
      }}>${w.tab}</button>`)}
  </div>`;
}
