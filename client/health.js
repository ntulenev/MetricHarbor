import {html,render,field,heading,select,submit,table,all,date} from "./ui.js";
import {projectPath} from "./routes.js";
import {inbox} from "./inbox.js";
import {ruleEditor} from "./quality.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Context} ctx */
export async function health(ctx){
  if(ctx.id==="reviews")return (await import("./reviews.js")).reviews(ctx);
  if(ctx.id==="alerts")return (await import("./alerts.js")).alerts(ctx);
  if(ctx.id==="inbox")return inbox(ctx);
  const admin=ctx.project.role==="admin", active=!ctx.project.archived;
  if(ctx.sub==="window"&&ctx.id){
    const [dataset,rules]=await Promise.all([
      ctx.api("/datasets/"+encodeURIComponent(ctx.id)),ctx.api("/quality/rules")
    ]);
    if(ctx.signal.aborted)return;
    const saved=rules.find((/** @type {Item} */ r)=>r.dataset===dataset.id);
    ctx.show(html`${heading("Reporting window")}
      <section class="panel work-form"><h2>${dataset.name}</h2>
        ${!active||dataset.archived?html`<p>Reporting is unavailable for archived projects and datasets.</p>`:
          html`${admin?"":html`<p>Ask a project administrator to change the rule or queue earlier periods.</p>
            <button type="button" @click=${ctx.refresh}>Refresh progress</button>`}
            ${ruleEditor(ctx,dataset,saved,admin,true)}`}
        <div class="row"><a href=${projectPath(ctx.project.slug,"health")}>Project health</a>
          ${admin&&active?html`<a href=${projectPath(ctx.project.slug,"overview/setup")}>Project setup</a>`:""}</div>
      </section>`);
    return;
  }
  const [report,impact,sets,review,rules]=await Promise.all([
    ctx.api("/workspace/health"),ctx.api("/workspace/migration-panel"+(ctx.id?"?dataset="+ctx.id:"")),all(ctx.api,"/datasets"),
    admin?ctx.api("/workspace/access-review"):null,ctx.api("/quality/rules")
  ]);
  const path="#"+ctx.project.id+"/";
  /** @param {string} command @param {Item} data */
  const post=(command,data)=>ctx.api("/workspace/"+command+"/"+crypto.randomUUID(),"POST",data);
  const owners=/** @type {Item[]} */(report.owners);
  const grants=/** @type {Item[]} */(review?.grants||[]);
  /** @param {string} dataset */
  const dependencies=dataset=>impact.impact.filter((/** @type {Item} */ w)=>w.dataset_id===dataset&&(w.published||w.draft))
    .map((/** @type {Item} */ w)=>html`<li><a href=${path+(w.published?"overview":"design")+"/"+w.dashboard}>
      ${w.name} · ${w.code} v${w.version} · ${w.published?"Published":"Draft"}</a></li>`);
  /** @param {Item} d */
  function deliverySettings(d){
    const check=owners.find(o=>o.id===d.owner_id);
    let expected={owner:d.owner_id??undefined,hours:d.hours??0};
    let resolving=false;
    return html`<form class="row" @submit=${submit(ctx,async(values,form)=>{
          if(resolving)return;
          try{
            await post("expect",{dataset:d.id,...values,expected});
          }catch(error){
            if(/** @type {Item} */(error).status!==412)throw error;
            const latest=await ctx.api("/workspace/health");
            const saved=latest.datasets.find((/** @type {Item} */ row)=>row.id===d.id);
            const slot=form.querySelector(".delivery-conflict"),save=form.querySelector("button");
            if(!saved||!form.isConnected||ctx.signal.aborted||!(slot instanceof HTMLElement)||!save)throw error;
            const members=/** @type {Item[]} */(latest.owners);
            const person=members.find(o=>o.id===saved.owner_id);
            const owner=form.elements.namedItem("owner"),hours=form.elements.namedItem("hours");
            if(!(owner instanceof HTMLSelectElement)||!(hours instanceof HTMLInputElement))throw error;
            resolving=true;
            save.disabled=true;
            /** @param {boolean} keep */
            const resolve=keep=>{
              const selection=keep&&owner.value!==(expected.owner??"")?owner.value:person?.id;
              if(!keep||Number(hours.value)===expected.hours)hours.value=String(saved.hours??0);
              owner.replaceChildren(new Option("Choose an active admin or editor",""),
                ...members.map(o=>new Option(o.name,o.id)));
              owner.value=members.some(o=>o.id===selection)?selection:"";
              expected={owner:saved.owner_id??undefined,hours:saved.hours??0};
              resolving=false;
              save.disabled=false;
              render(html`<small role="status">Review the owner and timer, then save to apply changes.</small>`,slot);
              owner.focus();
            };
            render(html`<p role="alert">Delivery settings changed in another session. Your edits are still here.</p>
              <p>Saved owner · ${person?.name||"Choose a new owner"} ·
                ${saved.hours?"Every "+saved.hours+" h":"Hourly timer off"}</p>
              <div class="row"><button type="button" @click=${()=>resolve(false)}>Use saved settings</button>
                <button type="button" @click=${()=>resolve(true)}>Review my changes</button></div>
              <small>Review keeps your edited fields and refreshes the others. Neither option saves.</small>`,slot);
            slot.focus();
            return;
          }
          if(ctx.sub==="delivery")ctx.go("overview/setup");else ctx.refresh();
        })}><label>Responsible member<select name="owner" required>
          <option value="" ?selected=${!check}>Choose an active admin or editor</option>
          ${owners.map(o=>html`<option value=${o.id} ?selected=${o.id===check?.id}>${o.name}</option>`)}
        </select></label>
        ${field("Hours between imports","hours",d.hours??(d.owner_id?0:24),"number")}
        <button>Save delivery settings</button><small>Use 0 to keep the owner and turn off the hourly timer.
          Reporting windows are separate.</small>
        <div class="delivery-conflict" tabindex="-1"></div></form>`;
  }
  /** @param {Item} d */
  function status(d){
    const alarms=/** @type {Item[]} */ (d.issues||[]);
    const check=owners.find(o=>o.id===d.owner_id);
    const links=dependencies(d.id);
    return html`<section class="panel work-form">
      <div class="row"><h2><a href=${path+"datasets/"+d.id}>${d.name}</a></h2>
      <strong>${d.overdue?"Delivery overdue":d.hours?"On time":"Hourly timer off"}</strong>
      ${active?html`<button @click=${()=>ctx.go("health/"+d.id)}>Review observations</button>`:""}</div>
      ${table(["Last delivery","Last change","Coverage","Expected","Owner"],[[
        date(d.last_imported_at),date(d.last_changed_at||d.last_imported_at),
        d.first?date(d.first)+" – "+date(d.last):"Empty",d.hours?"Every "+d.hours+" h":"—",check?.name||(d.owner_id?"Reassign owner":"Unassigned")
      ]])}
      ${alarms.length?html`<details open><summary>Recent import issues</summary>
        <ul>${alarms.map(r=>html`<li><a href=${path+"datasets/"+d.id+"/"+r.batch_id}>
          ${date(r.at)} · ${r.status} · ${r.rejected} rejected</a></li>`)}</ul></details>`:""}
      ${links.length?html`<details><summary>Affected dashboards</summary><ul>${links}</ul></details>`:""}
      ${impact.moreImpact?html`<a href=${path+"deliveries"}>See all source impact pages</a>`:""}
      ${ruleEditor(ctx,sets.find(s=>s.id===d.id)||d,rules.find((/** @type {Item} */ r)=>r.dataset===d.id),admin&&active)}
      <a href=${path+"datasets/"+d.id}>Reconcile batches and inspect receipts</a>
      ${admin&&active?html`<details><summary>Delivery settings</summary>
        ${deliverySettings(d)}</details>`:""}
    </section>`;
  }
  function access(){
    return html`<section class="panel work-form"><div class="row"><h2>Access review</h2>
      <strong>${ctx.project.anonymousViewer?"Public viewer enabled":"Private project"}</strong>
      <a href=${path+"members"}>Manage roles</a></div>
      ${table(["Member","Role","Account","Last audited change"],review.members.map((/** @type {Item} */ m)=>
        [m.name,m.role,m.blocked?"Blocked":"Enabled",m.last?date(m.last):"Unknown"]))}
      <h3>Service access</h3>
      <form class="work-form" @submit=${submit(ctx,async (values,form)=>{
        const ids=new FormData(form).getAll("revoke");
        const selected=grants.filter(g=>ids.includes(g.id));
        if(!selected.length)throw Error("Select at least one grant.");
        if(!confirm("Revoke access immediately for "+selected.map(g=>g.subject).join(", ")+"?"))return;
        await post("revoke-selected",{grants:selected.map(({id,revision})=>({id,revision}))});ctx.refresh();
      })}>
      ${table(["Subject","Profile","Status","Expires","Recent use"],grants.map(g=>[
        g.revoked||!active?g.subject:html`<label><input type="checkbox" name="revoke" value=${g.id}>${g.subject}</label>`,
        g.profile,g.revoked?"Revoked":Date.parse(g.expires)<Date.now()?"Expired":
          Date.parse(g.expires)-Date.now()<7*86400000?"Expires in 7 days or less":"Active",date(g.expires),date(g.last_used)
      ]))}
      <div class="row">${active&&grants.some(g=>!g.revoked)?html`<button>Revoke selected</button>`:""}
      <a href=${path+"integrations"}>Manage grants</a></div></form></section>`;
  }
  let page=0;
  const dataset=sets.find(d=>d.id===ctx.id&&!d.archived);
  if(ctx.sub==="delivery"){
    if(!admin||!active||!dataset){
      ctx.show(html`${heading("Delivery settings")}
        <section class="panel work-form"><p>Contact a project administrator to manage the delivery owner
          for an active dataset.</p><a href=${path+"health"}>Project health</a></section>`);
      return;
    }
    const current=report.datasets.find((/** @type {Item} */ d)=>d.id===dataset.id);
    if(current){
      ctx.show(html`${heading("Delivery settings")}
        <section class="panel work-form"><h2>${current.name}</h2>
          ${deliverySettings(current)}
          <a href=${path+"health"}>Project health</a></section>`);
      return;
    }
    ctx.go("health");
    return;
  }
  if(!dataset||!active){
    /** @param {number} next */
    const history=next=>ctx.run(async()=>{
      const data=await ctx.api("/workspace/health?offset="+next*25);
      report.changes=data.changes;
      report.more=data.more;
      page=next;
      show();
    });
    const show=()=>ctx.show(html`${heading("Project health",html`<a class="button" href=${path+"health/inbox"}>Quality inbox</a> <a class="button" href=${path+"health/alerts"}>Alert center</a> ${active?html`<a class="button" href=${path+"health/reviews"}>Report reviews</a>`:""}`)}
      ${report.datasets.length?report.datasets.map(status):html`<p>No active datasets.</p>`}
      <section class="panel work-form"><h2>Correction history</h2><div class="row">
        <button ?disabled=${!page} @click=${()=>history(page-1)}>Newer</button>
        <span>Page ${page+1}</span><button ?disabled=${!report.more}
          @click=${()=>history(page+1)}>Older</button></div>
      ${table(["Changed","Dataset","Field","Reason","Action"],report.changes.map((/** @type {Item} */ c)=>[
        date(c.at),sets.find(d=>d.id===c.dataset_id)?.name,c.field,c.reason,c.reversed_at?"Reversed":!active?"—":
        html`<button @click=${()=>ctx.run(async()=>{
          const reason=prompt("Restore all previous values from this batch? Enter a reason to confirm.");
          if(!reason?.trim())return;
          await post("undo",{dataset:c.dataset_id,correction:c.id,reason});ctx.refresh();
        })}>Undo batch</button>`
      ]))}</section>${admin?access():""}`);
    show();
    return;
  }
  const schema=/** @type {Item[]} */(dataset.fields);
  const options=schema.filter(f=>f.type==="number"&&!f.keyPart);
  let dirty=false, search=0;
  /** @type {(string|undefined)[]} */
  let cursors=[];
  /** @param {Item} query */
  async function find(query){
    if(dirty&&!confirm("Discard unsaved edits on this page?"))return;
    const generation=++search;
    const data=await post("find-rows",{...query,dataset:ctx.id});
    if(generation!==search||ctx.signal.aborted)return;
    dirty=false;
    ctx.guard(()=>true);
    // Remove the previous form, including its live input properties, before rebinding row IDs.
    ctx.show(html`<p>Loading observations…</p>`);
    /** @param {number} offset */
    const go=offset=>ctx.run(()=>find({...query,offset,cursor:cursors[offset/100]}));
    const offset=Number(query.offset||0);
    if(!offset)cursors=[];
    const rows=/** @type {Item[]} */ (data.rows.slice(0,100));
    cursors[offset/100+1]=rows.at(-1)?.id;
    const key=query.key||options[0]?.key;
    /** @param {Item} row */
    const labels=row=>schema.filter(f=>f.type!=="number"||f.keyPart).map(f=>row.payload[f.key]?.Text??"—").join(" / ");
    ctx.show(html`${heading("Review "+dataset?.name,html`<a href=${path+"health"}>Back to health</a>`)}
      ${dataset?ruleEditor(ctx,dataset,rules.find((/** @type {Item} */ r)=>r.dataset===dataset.id),admin&&active):""}
      <form class="panel work-fields" @submit=${submit(ctx,find)}>
      ${field("Date in UTC","date",query.date||"","date",false)}
      ${select("Search field","dimension",[["","Any field"],...schema.map(f=>[f.key,f.name])],query.dimension)}
        ${field("Exact dimension value","term",query.term||"","text",false)}
      ${field("Row ID","row",query.row||"","text",false)}
        ${field("Batch ID","batch",query.batch||"","text",false)}
      ${select("Measure","key",options.map(f=>[f.key,f.name]),key)}
      <button>Find rows</button></form>
      ${!key?"No editable measures.":html`<form class="panel work-form" @submit=${submit(ctx,async values=>{
        const changed=rows.filter(r=>values[r.id]!==r.payload[key]?.Text&&values[r.id]!=="");
        if(!changed.length)throw Error("Edit a value first.");
        const changes=changed.map(r=>({id:r.id,revision:r.revision,value:values[r.id]}));
        const dlg=/** @type {HTMLDialogElement} */(document.getElementById("correction-review"));

        render(html`<h2>Review ${changes.length} changes</h2>
          ${table(["Observed","Dimensions","Before","After"],changed.map(r=>[date(r.observed_at),labels(r),
            r.payload[key]?.Text??"—",values[r.id]]))}
          <ul>${dependencies(ctx.id)}</ul>
        ${impact.moreImpact?html`<p>More bindings in Imports and migration. Review all pages before applying.</p>`:""}
          <div class="row"><button @click=${()=>dlg.close()}>Back</button>
          <button class="primary" @click=${()=>ctx.run(async()=>{
            dlg.close();
            await post("correct",{dataset:ctx.id,stamp:data.stamp,field:key,changes,reason:values.reason});
            ctx.guard(()=>true);ctx.go("health");
          })}>Apply correction</button></div>`,dlg);
        dlg.showModal();
      })} @input=${()=>{search++;dirty=true;ctx.guard(()=>confirm("Discard these edits?"));}}>
      <div class="row"><button type="button" ?disabled=${!offset} @click=${()=>go(offset-100)}>Previous</button>
        <button type="button" ?disabled=${data.rows.length<=100} @click=${()=>go(offset+100)}>Next</button>
        <small>${rows.length} shown · Page ${offset/100+1} · Edits apply together.</small></div>
      ${table(["Observed","Dimensions","Current","New value"],rows.map(r=>[date(r.observed_at),labels(r),
        r.payload[key]?.Text??"—",field("Value for "+labels(r),r.id,r.payload[key]?.Text??"","text",false)]))}
      ${field("Correction reason","reason")}
      <div class="row"><button class="primary">Review correction</button>
      <a href=${path+"health"}>Cancel</a></div></form><dialog id="correction-review"></dialog>`}`);
  }
  await find({});
}
