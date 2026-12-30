import {projectPath} from "./routes.js";
import { html, heading, field, select, table, submit } from "./ui.js";

/** @param {import("./ui.js").Context} ctx */
export async function settings(ctx) {
  const p = ctx.project;
  let state = await ctx.api("/settings");
  let draft = {...state.preferences};
  let dirty = false;
  ctx.guard(() => !dirty || confirm("Discard unsaved project settings?"));
  window.addEventListener("beforeunload", e => {
    if (dirty) { e.preventDefault(); e.returnValue = true; }
  }, {signal:ctx.signal});
  const names = {name:"Project name",description:"Description",landing:"Open project at",zone:"Display time zone"};
  /** @param {string} key @param {string} val */
  const display = (key,val) => key==="landing" ?
    state.links.find((/** @type {any} */ link)=> link.path===val)?.title || "Dashboard list" : val || "—";
  const reset = () => { dirty=false; ctx.refresh(); };
  async function save(){
    try {
      await ctx.api("/settings","PUT",draft,state.revision);
      reset();
    } catch (e) {
      if (!(e instanceof Error && "status" in e && e.status===412)) throw e;
      state = await ctx.api("/settings");
      draw(true,true);
    }
  }
  /** @param {string} iso */
  const stamp=iso=>{
    if(!iso)return "—";
    try{return new Date(iso).toLocaleString(undefined,{timeZone:state.preferences.zone});}
    catch{return new Date(iso).toISOString();}
  };
  function draw(review=false,conflict=false){
    const changes=Object.entries(names).filter(([key])=>draft[key]!==state.preferences[key]);
    ctx.show(html`${heading("Project settings")}
      <div class="panel workspace-summary">
        <div><small>${p.archived?"Archived":p.anonymousViewer?"Public viewer enabled":"Private project"}</small>
        <h2>${state.preferences.name}</h2><p>${p.slug} · ${p.id}</p>
        ${p.role?html`<a href=${projectPath(p.slug)}>Open stable dashboard link</a>`:""}</div>
        <div><small>Administrators</small><p>${p.admins.join(", ")}</p>
        <small>Last delivery · ${state.preferences.zone}</small><p>${stamp(p.lastImportedAt)}</p>
        <small>Last change</small><p>${stamp(state.changed)}</p></div>
      </div>
      ${p.archived?html`<p>Archived projects are read-only. ${state.preferences.description}</p>
        ${ctx.me.portal?html`<button @click=${()=>ctx.run(async()=>{
          if(confirm("Restore this project privately?")) {await ctx.api("/restore","POST",undefined,state.revision);reset();}
        })}>Restore project</button>`:""}`:
        review?html`<h2 tabindex="-1" id="review">${conflict?"A newer version was saved":"Review changes"}</h2>
          <p>Saving updates project settings only. Existing addresses, records and access stay unchanged.</p>
          ${table(["Setting","Current","Your changes"],changes.map(([key,label])=>[label,
            display(key,state.preferences[key]),display(key,draft[key])]))}
          <div class="row"><button @click=${()=>draw()}>Back</button>
          <button @click=${reset}>${conflict?"Reload":"Cancel"}</button>
          ${conflict?html`<button class="primary" @click=${()=>draw(true)}>Review changes</button>`:
            html`<button class="primary" ?disabled=${!changes.length&&!state.request}
                @click=${()=>ctx.run(save)}>Save settings</button>`}</div>`:
        html`<form class="panel work-form" @input=${()=>dirty=true}
          @submit=${submit(ctx,async values=>{draft=values;dirty=true;draw(true);})}>
          <h2>Display and navigation</h2>
          ${state.request?html`<p>Requested name · ${state.request}
            ${ctx.me.portal?html`<button type="button" @click=${(/** @type {Event} */e)=>{
              const f=/** @type {HTMLButtonElement} */(e.target).form;
              if(f){ const input=f.querySelector("input"); if(input) input.value=state.request; dirty=true;}
            }}>Use requested name</button>`:""}</p>`:""}
          <div class="work-fields">${field(names.name,"name",draft.name)}
          ${field(names.description,"description",draft.description,"text",false)}
          ${p.role?select(names.landing,"landing",[["","Dashboard list"],...state.links.map(
            (/** @type {any} */ l)=>[l.path,l.title])], draft.landing):html`<input type="hidden" name="landing" value="">`}
          ${field(names.zone,"zone",draft.zone)}</div>
          <small>${ctx.me.portal?"Saving clears any pending name request.":"Name changes require portal approval."}
          Use an IANA zone such as Europe/Oslo. Dataset dates keep their original time zones.</small>
          <div class="row"><button type="button" @click=${reset}>Cancel</button>
          <button class="primary">Review changes</button></div></form>`}
    `);
    if(review) document.getElementById("review")?.focus();
  }
  draw();
}
