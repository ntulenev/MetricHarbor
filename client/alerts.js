import {html,render,heading,select,submit,all,date} from "./ui.js";
/** @import {Context,Item} from "./ui.js" */

const kinds=[["above","Above"],["below","Below"],["target","Outside metric target"],
  ["missing","Missing measurement"],["change","Day-over-day change (%)"],["baseline","Deviation from mean (%)"]];

/** @param {Context} ctx */
export async function alerts(ctx){
  const admin=ctx.project.role==="admin"&&!ctx.project.archived;
  const [list,health,metrics]=await Promise.all([ctx.api("/alerts"),ctx.api("/workspace/health"),
    admin?all(ctx.api,"/metrics"):[]]);
  const channels=/** @type {Item[]} */(admin?await ctx.api("/alerts/subscriptions"):[]);
  const watches=/** @type {Item[]} */(list);
  const owners=/** @type {Item[]} */(health.owners);
  const available=metrics.filter(m=>m.aggregation!=="percentOfTotal"&&!m.schema.archived&&
    !watches.some(w=>w.metric===m.id&&w.version===m.version));
  /** @param {string} id */
  const member=id=>id?owners.find(m=>m.id===id)?.name||"Former member":"Unassigned";
  /** @param {Item} w */
  const path=w=>"/alerts/"+w.key+"/"+w.version;
  /** @param {Item} w @param {Item} input */
  async function act(w,input){
    await ctx.api(path(w)+"/action","PUT",input,w.revision);
    ctx.refresh();
  }
  async function check(){
    await ctx.api("/alerts/check","POST",{});
    ctx.refresh();
  }
  /** @param {Item} w @param {HTMLElement} target @param {number} offset */
  async function history(w,target,offset){
    const limit=10;
    const entries=/** @type {Item[]} */(await ctx.api(path(w)+"/history?limit=11&cursor="+offset));
    render(html`<ol class="quality-log">${entries.slice(0,limit).map(e=>html`<li>
      <strong>${e.kind}</strong> · ${date(e.at)} · ${e.actor?member(e.actor):"System"}
      <div>${e.comment||(e.kind==="assign"?member(e.watch.assignee):e.watch.reading?.day)}</div>
    </li>`)}</ol><div class="row">
      ${offset?html`<button @click=${()=>ctx.run(()=>history(w,target,offset-limit))}>Newer</button>`:""}
      ${entries.length>limit?html`<button @click=${()=>ctx.run(()=>history(w,target,offset+limit))}>Older</button>`:""}
    </div>`,target);
  }
  /** @param {Item} [w] */
  function form(w){
    const rule=w?.rule;
    let kind=rule?.kind||"above";
    /** @param {string} label @param {string} name @param {number} value */
    const days=(label,name,value)=>html`<label>${label}<input required type="number" min="1" max="30" name=${name} .value=${String(value)}></label>`;
    /** @param {HTMLFormElement} f */
    const toggle=f=>{
      kind=String(new FormData(f).get("kind"));
      for(const field of f.querySelectorAll("input")){
        if(field.name!=="threshold"&&field.name!=="baseline")continue;
        field.disabled=field.name==="baseline"?kind!=="baseline":["missing","target"].includes(kind);
        if(field.parentElement)field.parentElement.hidden=field.disabled;
      }
    };
    return html`<details><summary>${w?"Edit rule":"Add rule"}</summary>
      <form class="work-form" @change=${(/** @type {Event} */e)=>toggle(/** @type {HTMLFormElement} */(e.currentTarget))}
        @submit=${submit(ctx,async d=>{
          const metric=w||available[Number(d.metric)];
          if(!metric)throw Error("Select an available metric version.");
          if(!w&&d.kind==="target"&&!metric.goal)throw Error("Select a metric with a target.");
          await ctx.api(path(metric)+"/rule","PUT",{kind:d.kind,threshold:d.threshold?Number(d.threshold):null,
            consecutive:Number(d.consecutive),recovery:Number(d.recovery),windowDays:Number(d.baseline||1),
            severity:d.severity,enabled:d.enabled==="on"},w?.revision??1);
          await check();
        })}>
        ${w?"":select("Metric version","metric",available.map((m,i)=>[String(i),m.name+" · "+m.key+" v"+m.version]),"0")}
        <div class="row">${select("Condition","kind",kinds,kind)}
          <label ?hidden=${["missing","target"].includes(kind)}>Threshold
            <input name="threshold" required type="number" step="any" .value=${String(rule?.threshold??"")}
              ?disabled=${["missing","target"].includes(kind)}></label>
          <label ?hidden=${kind!=="baseline"}>Baseline days
            <input name="baseline" required type="number" min="2" max="60" ?disabled=${kind!=="baseline"}
              .value=${String(kind==="baseline"?rule.windowDays:7)}></label>
          ${select("Severity","severity",["warning","critical"],rule?.severity||"warning")}
        </div><div class="row">${days("Days to open","consecutive",rule?.consecutive||1)}
          ${days("Days to recover","recovery",rule?.recovery||1)}
          <label><input name="enabled" type="checkbox" .checked=${rule?.enabled??true}> Enabled</label>
          <button>Save and check</button></div>
        <small>Changes retire an open incident. Percentage rules use the absolute change from a nonzero reference.</small>
      </form></details>`;
  }
  /** @param {Item} w */
  function card(w){
    const r=w.reading;
    return html`<article class="panel work-form quality-card" data-state=${w.state}>
      <div class="row"><strong class="quality-state">${w.state}</strong>
        <strong>${w.name} · v${w.version}</strong> ${w.rule.severity} · ${w.key}</div>
      <div>${kinds.find(k=>k[0]===w.rule.kind)?.[1]} ${w.rule.threshold??""}
        · Open after ${w.rule.consecutive} d · Recover after ${w.rule.recovery} d
        ${w.rule.kind==="baseline"?" · "+w.rule.windowDays+" d baseline":""}</div>
      ${r?html`<div>${r.day} · ${r.value==null?"No observation":r.value+" "+w.unit}
        ${r.reference!=null?" · Reference "+r.reference:""}
        ${r.violation==null?" · Insufficient data":""}</div>`:""}
      ${w.since?html`<div class="row">Since ${w.since} · ${member(w.assignee)}
        ${w.state==="open"&&!ctx.project.archived?html`<button @click=${()=>ctx.run(()=>act(w,{action:"acknowledge"}))}>
          Acknowledge</button>`:""}</div>`:""}
      ${w.since&&!ctx.project.archived?html`<details><summary>Assign, comment or resolve</summary>
        <form class="row" @submit=${submit(ctx,d=>act(w,{action:"assign",assignee:d.person||null}))}>
          ${select("Responder","person",[["","Unassigned"],...owners.map(m=>[m.id,m.name])],w.assignee||"")}
          <button>Save assignment</button></form>
        <form class="row" @submit=${submit(ctx,d=>act(w,{action:d.action,comment:d.comment}))}>
          <label>Private note<textarea required maxlength="1000" name="comment"></textarea></label>
          <button name="action" value="comment">Add note</button>
          <button name="action" value="resolve">Resolve for this day</button></form></details>`:""}
      ${admin?form(w):""}
      <details @toggle=${(/** @type {Event} */e)=>{
        const el=/** @type {HTMLDetailsElement} */(e.currentTarget);
        if(el.open)ctx.run(()=>history(w,/** @type {HTMLElement} */(el.querySelector("div")),0));
      }}><summary>History</summary><div aria-live="polite">Loading…</div></details>
    </article>`;
  }
  /** @param {Item} channel */
  function subscription(channel){
    const s=channel.subscription;
    const hours=Array.from({length:24},(_,i)=>[String(i),String(i).padStart(2,"0")+":00"]);
    return html`<form class="row" @submit=${submit(ctx,async d=>{
      await ctx.api("/alerts/subscriptions/"+channel.alias,"PUT",{enabled:d.enabled==="on",
        criticalOnly:d.critical==="on",quietFrom:Number(d.from),quietUntil:Number(d.until)},channel.revision);
      ctx.refresh();
    })}>
      <strong>${channel.alias} · ${channel.kind}</strong>
      <label><input type="checkbox" name="enabled" .checked=${s.enabled}> Subscribe</label>
      <label><input type="checkbox" name="critical" .checked=${s.criticalOnly}> Critical only</label>
      ${select("Quiet from (UTC)","from",hours,String(s.quietFrom))}
      ${select("Until (UTC)","until",hours,String(s.quietUntil))}
      <button>Save subscription</button>
      <small>${channel.retrying?"Delivery pending":channel.lastSent?"Last sent "+date(channel.lastSent):"No deliveries yet"}</small>
    </form>`;
  }
  const active=watches.filter(w=>w.since).sort((a,b)=>a.rule.severity.localeCompare(b.rule.severity));
  ctx.show(html`${heading("Alert center",html`<a href=${"#"+ctx.project.id+"/health"}>Project health</a>
    ${ctx.project.archived?"":html`<button @click=${()=>ctx.run(check)}>Check now</button>`}`)}
    <p>Checks use the last complete day in each dataset’s time zone, across all groups.</p>
    ${admin&&available.length?html`<section class="panel quality-rule">${form()}</section>`:""}
    ${admin?html`<details class="panel"><summary>Notifications · ${channels.filter(c=>c.subscription.enabled).length} subscribed</summary>
      ${channels.length?html`<p>Grouped incident changes only. Equal hours disable quiet time.</p>
        ${channels.map(subscription)}`:html`<p>No delivery destinations. A host operator can configure email and HTTPS webhooks.</p>`}
    </details>`:""}
    <h3>Active incidents · ${active.length}</h3>
    ${active.length?active.map(card):html`<p>No open incidents.</p>`}
    <h3>Other rules</h3>${watches.filter(w=>!w.since).map(card)}`);
}
