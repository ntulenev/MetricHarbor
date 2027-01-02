import {align,editHistory,copySections,fromPreset} from "./design-tools.js";
import {fragment,restoreFilters,crossFilter} from "./explore.js";
import {repeat} from "lit-html/directives/repeat.js";
import {projectPath,publicationPath,routeNames,resolveName} from "./routes.js";
import { seriesPath,readPage,visibleReadings,readingSlots,defaultPeriod as initialPeriod } from "./page-query.js";
import {exportWidgets,sessionChoice,rememberChoice,visibleRequest,panelWidgets} from "./visibility.js";
import {panelEditor,panelBar} from "./panels.js";
import {rankingEditor} from "./ranking.js";
import {filterControl} from "./filters.js";
import {days,analysisChoices,readAnalysis} from "./time-analysis.js";
import {coverage,scopeLabels} from "./widget-scope.js";
import {describe,filterGroups} from "./filter-values.js";
import {detailPicker,linkedPeriod} from "./details.js";
import {targetLabel} from "./goals.js";
import {compatiblePanel} from "./report-data.js";
import { explain,personal } from "./views.js";
import { archive } from "./history.js";
import "gridstack/dist/gridstack.min.css";
import "./board.css";
import "./report.css";
import {exportReport} from "./report-export.js";
import {monthWindow,inclusive} from "./report-period.js";
import {
  html,
  field,
  select,
  submit,
  heading,
  all,
  render,
  date,
} from "./ui.js";
import { fill, widgetColor } from "./charts.js";
/** @import {Context,Item} from './ui.js' */
import {audienceSummary} from "./story-text.js";
import {addContent,content} from "./story-blocks.js";
import {reportTypes,checkChart,chartChoices,chartHint} from "./advanced-series.js";
import "./advanced.css";
import {monitored,relevant,watchMarkers} from "./alert-markers.js";
import "./live-views.css";
import {defaultsOnly,selectionPath,selectionStatus,validBindings} from "./selection-guard.js";
import {createViewMenu,effective,savedId,publicationImpact} from "./live-views.js";
import {annotationEditor} from "./annotations.js";
import "./story.css";
const uid = () => crypto.randomUUID();
/** @param {Context} ctx */
export async function boards(ctx) {
  const { api, project, id, page, show, run, go, signal } = ctx;
  const mine=personal(ctx);
  const edit = ["admin", "editor"].includes(project.role) && !project.archived;
  const draft = edit && page === "design";
  if(!draft&&mine.enabled&&!project.archived&&id==="report-updates"){
    const {notices}=await import("./workspace.js");
    if(!signal.aborted)await notices(ctx);
    return;
  }
  if(edit&&id==="proposals"){
    const {proposals}=await import("./proposals.js");
    if(!signal.aborted)await proposals(ctx);
    return;
  }
  if(edit&&id==="templates"){
    const {templates}=await import("./templates.js");
    if(!signal.aborted)await templates(ctx);
    return;
  }
  const published = !id || draft ? await all(api, "/dashboards") : [];
  if (!id) {
    const list = edit ? await all(api, "/dashboards?draft=true") : published;
    if(mine.enabled&&!project.archived)await mine.sync();
    if(signal.aborted)return;
    const names=ctx.me.publicView?new Map():routeNames(published.map(b=>({id:b.id,name:b.design.name})),project.slug);
    let favorites=false;
    function drawList(){
      const saved=list.filter(b=>mine.favorite(b.id));
      const visible=favorites?saved:[...saved,...list.filter(b=>!mine.favorite(b.id))];
      show(
        html`${heading("Dashboards")}
          ${project.landingUnavailable?html`<p role="status">Your start page is no longer published. Choose a dashboard.</p>`:""}
        ${edit
          ? html`<form
              class="row"
              @submit=${submit(ctx, async (d) => {
                const b = await api("/dashboards", "POST", d);
                go("design/" + b.id);
              })}
            >
              ${field("Dashboard name", "name")}<button class="primary">
                Create dashboard
              </button>
              ${ctx.me.demo?"":html`<button type="button" @click=${()=>go("overview/setup/starter")}>Start from a metric</button>`}
              <button type="button" @click=${()=>go("overview/templates")}>Use a template</button>
              <button type="button" @click=${()=>go("overview/proposals")}>Review proposals</button>
            </form>`
          : ""}
        ${mine.enabled&&list.length?html`<div class="board-switch">
          ${!project.archived?html`<button @click=${()=>go("overview/report-updates")}>Report updates</button>`:""}
          <div role="group" aria-label="Show dashboards">
            <button aria-pressed=${!favorites} @click=${()=>{favorites=false;drawList();}}>All dashboards <span>${list.length}</span></button>
            <button aria-pressed=${favorites} @click=${()=>{favorites=true;drawList();}}>Favorites <span>${saved.length}</span></button>
          </div>
          <small>${mine.synced?"Published favorites sync across devices. Draft favorites stay in this browser.":
            "Showing favorites saved in this browser. Changes here will stay on this device."}</small>
          ${!mine.synced&&!project.archived?html`<button @click=${()=>run(async()=>{
            await mine.sync();
            if(!signal.aborted)drawList();
          })}>Retry sync</button>`:""}
        </div>`:""}
        ${visible.length
          ? html`<div class="panel board-list">
              ${repeat(visible,b=>b.id,b=>{
                const live = published.find((p) => p.id === b.id);
                return html`<div class="row board-link">
                  <div class="board-title">
                  <a
                    href=${live?publicationPath(project,b.id,names.get(b.id)):projectPath(project.slug,"design/"+b.id)}
                    >${b.design.name}</a
                  >
                  <small
                    >${live ? "Published " + date(live.publishedAt) : "Draft"}
                    ${live && live.revision !== b.revision
                      ? "· Unpublished changes"
                      : ""}</small
                  >
                  </div>
                  ${mine.star(live||b,drawList)}
                  ${edit&&live?html`<button @click=${()=>run(async()=>{
                    const {exportLayout}=await import("./templates.js");
                    if(!signal.aborted)await exportLayout(ctx,live);
                  })}>Save template</button>`:""}
                  ${edit
                    ? html`<button @click=${() => go("design/" + b.id)}>
                        Edit
                      </button>`
                    : ""}
                </div>`;
              })}
            </div>`
          : favorites?html`<div class="panel empty" role="status">
              <h2>No favorites yet</h2>
              <p>Choose Favorite beside a dashboard to save it here.</p>
              <button @click=${()=>{favorites=false;drawList();}}>Browse all dashboards</button>
            </div>`:html`<div class="panel empty" role="status">
              <p>No dashboards yet.</p>
              <p>${edit?"Create a dashboard above or start with a template.":
                ctx.me.publicView?"No dashboards are available at this link.":"A dashboard will appear here once an editor publishes it."}</p>
            </div>`}`,
      );
    }
    drawList();
    return;
  }
  const path = "/dashboards/" + id,
    live = draft ? await api("/dashboards/"+id).catch(error=>{
      if(error.status!==404)throw error;
      return undefined;
    }) : undefined;
  const useViews=mine.enabled&&!draft&&!project.archived;
  const openingTime=performance.now();
  function markOpening(/** @type {string} */ name){
    if(signal.aborted)return;
    performance.clearMeasures(name);
    performance.measure(name,{start:openingTime});
  }
  const light=defaultsOnly(history.state);
  const viewsPath=selectionPath(id,history.state);
  const savedViews=useViews?api(viewsPath,"GET",undefined,undefined,signal)
    .catch(()=>null).finally(()=>markOpening("harbor-views")):null;
  /** @type {Item[]|null|undefined} */
  let signals=[];
  let denied=false;
  /** @type {(()=>void)|undefined} */
  let refreshAlerts;
  if(!draft&&!ctx.me.demo&&!ctx.me.publicView&&!project.archived){
    signals=undefined;
    const timeout=AbortSignal.timeout(15000);
    watchMarkers(()=>api("/alerts/markers/"+id,"GET",undefined,undefined,AbortSignal.any([signal,timeout])),
      signal,value=>{signals=value;refreshAlerts?.();},error=>{
        denied=true;
        refreshAlerts?.();
        ctx.error(error);
      });
  }
  const [board,metrics,designer] = await Promise.all([
    api(path + (draft ? "/draft" : "")),
    all(api,draft?"/metrics":"/metrics?dashboard="+id),
    draft ? import("./designer-grid.js").catch(()=>null) : null,
  ]);
  if (signal.aborted||denied) return;
  markOpening("harbor-metadata");
  if (draft && !designer) {
    // Browsers remember failed imports for this document. Retry with a fresh document.
    show(html`<section class="panel" role="alert">
      <h2>The dashboard designer could not load</h2>
      <p>Check your connection and reload the page to try again.</p>
      <button @click=${()=>location.reload()}>Reload page</button>
      <a href=${projectPath(project.slug)}>Back to dashboards</a>
    </section>`);
    return;
  }
  /** @type {Item} */
  const design = draft ? structuredClone(board.design) : board.design;
  const recovery=archive(ctx,board);
  /** @type {Item[]} */
  const pages = design.pages;
  const names=routeNames(pages);
  const requested=ctx.namedPage&&ctx.sub?resolveName(names,ctx.sub):ctx.sub;
  if (ctx.sub && !pages.some(p => p.id === requested)) {
    show(html`${heading("Page unavailable")}
      ${history.state?.detail?html`<button class="back-source" @click=${()=>history.back()}>Back to source</button>`:""}
      <p role="alert">This page is no longer available in this dashboard.</p>
      <button @click=${() => go(page + "/" + id)}>Open start page</button>`);
    return;
  }
  /** @param {string} pageId */
  const url=pageId=>publicationPath(project,id,ctx.boardName,
    ctx.boardName?names.get(pageId):pageId);
  let sharedHash=!draft&&!ctx.me.publicView&&location.hash.startsWith("#view=")?location.hash:"";
  const fromView=sharedHash.startsWith("#view=saved-");
  if(!draft&&ctx.boardName)ctx.replace?.(url(requested)+(fromView?sharedHash:""));
  let tab = pages.find((p) => p.id === (requested || design.start)) || pages[0],
    section = tab?.sections[0];
  /** @type {Item|undefined} */
  let selected,
    mode = "Data",
    preview = false,
    dirty = false,
    revision = board.revision,
    view = new AbortController();
  /** @type {Item} */
  let period = history.state?.reloadPeriod || defaultPeriod();
  /** @type {Item[]|null} */
  const views=await savedViews;
  if(signal.aborted)return;
  const viewMenu=views?createViewMenu(ctx,board,views,metrics,draw,light):null;
  /** @param {Item} p */
  function pageDefault(p){
    return views?.find(v=>v.default&&v.page===p?.id);
  }
  const starting=pageDefault(tab);
  /** @type {Item|undefined} */
  let source;
  /** @param {boolean} [unavailable] */
  function reviewSelection(unavailable=false){
    view.abort();
    show(html`${heading(unavailable?"Saved views unavailable":"Default view needs review")}
      <section class="panel">
        <p role="alert">${unavailable?"Your saved filters could not be checked.":
          "This selection no longer matches the dashboard or saved view."}
          Readings are paused to avoid showing different dates or filters.</p>
        <div class="row"><button class="primary" @click=${()=>ctx.refresh()}>Retry</button>
        <button @click=${()=>{
          history.replaceState({usePublished:revision},"",url(tab.id));
          ctx.refresh();
        }}>Open published defaults</button></div>
        <small>Published defaults use the dashboard dates and clear your personal filters.</small>
      </section>`);
  }
  if(useViews&&!sharedHash){
    const status=selectionStatus(history.state,{publication:revision,page:tab?.id,account:ctx.me.id,dashboard:id},views);
    if(status==="unavailable"||status==="review")return reviewSelection(status==="unavailable");
    if(status==="restore")source=views?.find(v=>v.id===history.state.selectionScope.view);
    if(status==="default"&&starting){
      if(starting.publication!==revision)return reviewSelection();
      source=starting;
      period=effective(starting);
    }
  }
  if(fromView){
    const key=savedId(sharedHash);
    const opened=key&&useViews?await api("/views/"+key,"GET",undefined,undefined,signal).catch(()=>null):null;
    if(signal.aborted)return;
    if(!opened||opened.dashboard!==id||opened.page!==tab?.id||opened.publication!==revision){
      show(html`${heading("View unavailable")}
        <p role="alert">This view needs review, was revoked, or is no longer available to your account.</p>
        <a href=${url(tab?.id)}>Open the dashboard without this view</a>`);
      return;
    }
    source=opened;
    period=effective(opened);
    sharedHash="";
  }
  let restorePin=history.state?.pin;
  /** @type {Map<string,string>} */
  const choices=new Map();
  if(!draft&&history.state?.detail&&tab){
    const compatible=linkedPeriod(tab,period);
    if(history.state.requiredField&&period["filter."+history.state.requiredField]&&
       !compatible["filter."+history.state.requiredField]){
      show(html`${heading("Detail filters changed")}
        <p role="alert">The published page no longer accepts this selection.</p>
        <button class="back-source" @click=${()=>history.back()}>Back to source</button>`);
      return;
    }
    period=compatible;
  }
  function defaultPeriod() {
    return initialPeriod(design);
  }
  /** @param {Item} w */
  const minimum=(w)=>w.type==="kpi"?{width:3,height:3}:{width:4,height:5};
  /** @param {Item} w */
  const undersized=(w)=>w.layout.width<minimum(w).width||w.layout.height<minimum(w).height;
  const compactDesigner = matchMedia("(max-width:1200px)");
  const media = matchMedia("(max-width:760px)");
  signal.addEventListener("abort", () => {
    document.body.classList.remove("viewer-preview","report-mode");
    view.abort();
  });
  if (draft) compactDesigner.addEventListener("change", () => {if(!preview)draw();}, { signal });
  function focusInspector() {
    if (media.matches) document.querySelector(".inspector")?.scrollIntoView();
  }
  /** @param {Item} w */
  const metric = (w) =>
    metrics.find(
      (m) => m.id === w.metricId && m.version === w.metricVersion,
    ) ?? { schema: { fields: [] }, dimensions: [] };
  /** @param {Item} list */
  const bottom = (list) =>
    Math.max(
      0,
      ...list.widgets.map(
        (/** @type {Item} */ w) => w.layout.y + w.layout.height,
      ),
    );
  /** @param {Item} p */
  function switchPage(p) {
    if (!draft) {
      if (tab === p) return;
      const start=pageDefault(p);
      if(start&&start.publication!==revision&&
        !confirm("The default view needs review. Open published defaults and inspect My views?"))return;
      if(useViews&&!views){go("overview/"+id+"/"+p.id);return;}
      source=start?.publication===revision?start:undefined;
      period=start?(source?effective(source):defaultPeriod()):linkedPeriod(p,period);
      filterHistory.length=0;
      linkNotice="";
      history.pushState({reloadPeriod:period}, "", url(p.id));
    }
    tab = p;
    section = p.sections[0];
    selected = undefined;
    draw();
  }
  const edits=draft?editHistory(design):null;
  const presets=/** @type {Map<string,Item>} */(new Map());
  let device="Desktop",autoPreview=false,previewTimer=0;
  /** @param {number} delta */
  function restoreEdit(delta){
    const snapshot=edits?.restore(delta);
    if(!snapshot)return;
    const currentPage=tab?.id,currentSection=section?.id,currentWidget=selected?.id;
    pages.splice(0,pages.length,...snapshot.pages);
    for(const key of Object.keys(design))if(!Object.hasOwn(snapshot,key))delete design[key];
    Object.assign(design,snapshot,{pages});
    tab=pages.find(p=>p.id===currentPage)||pages.find(p=>p.id===design.start)||pages[0];
    section=tab?.sections.find((/** @type {Item} */ s)=>s.id===currentSection)||tab?.sections[0];
    selected=section?.widgets.find((/** @type {Item} */ w)=>w.id===currentWidget);
    dirty=JSON.stringify(design)!==JSON.stringify(board.design);
    if(dirty)recovery.remember(design,revision);
    else recovery.remember();
    draw();
  }
  function checkpoint(){
    edits?.checkpoint(design);
    dirty=true;
    recovery.remember(design,revision);
    const undo=document.querySelector("#undo-edit"),redo=document.querySelector("#redo-edit");
    if(undo instanceof HTMLButtonElement)undo.disabled=!edits?.canUndo();
    if(redo instanceof HTMLButtonElement)redo.disabled=!edits?.canRedo();
  }
  /** @param {Item} [original] */
  function duplicate(original){
    const name=prompt(original?"Section title":"Page name",(original||tab).name+" copy")?.trim();
    if(!name)return;
    if(original){
      const [copy]=copySections([original],uid);
      copy.name=name;
      tab.sections.splice(tab.sections.indexOf(original)+1,0,copy);
      section=copy;
    }else{
      const copy={...structuredClone(tab),id:uid(),name,sections:copySections(tab.sections,uid)};
      pages.splice(pages.indexOf(tab)+1,0,copy);
      tab=copy;
      section=tab.sections[0];
    }
    selected=undefined;
    changed();
  }
  /** @param {Item} target @param {string} name */
  function reuse(target,name){
    if(!name)return;
    if(bottom(target)>1000){alert("This section has no more space.");return;}
    if(pending&&!confirm("Discard unapplied widget changes?"))return;
    pending=false;
    const preset=presets.get(name);
    if(!preset)return;
    section=target;
    selected=fromPreset(preset,uid,bottom(target));
    target.widgets.push(selected);
    mode="Data";
    changed();
    focusInspector();
  }
  function changed() {
    checkpoint();
    draw();
  }
  let busy = false;
  let pending = false;
  if (draft) document.addEventListener("click", event => {
    if (!pending || !(event.target instanceof Element)) return;
    if (!event.target.closest("#content button") || event.target.closest(".inspector form")) return;
    if (confirm("Discard unapplied widget changes?")) pending = false;
    else {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, {capture:true,signal});
  if (draft) ctx.guard(() => !dirty && !pending && !busy ||
    confirm("Leave and discard unsaved dashboard edits?"));
  if (draft) window.addEventListener("beforeunload", e=>{
    if (dirty || pending || busy) e.preventDefault();
  },{signal});
  /** @param {()=>Promise<void>} operation */
  async function write(operation) {
    if (busy) return;
    if (pending) throw Error("Apply the widget changes first.");
    busy = true;
    const content = document.getElementById("content");
    if (content) content.inert = true;
    try { await operation(); }
    finally { busy = false; if (content) content.inert = false; }
  }
  async function save() {
    const sent = JSON.stringify(design);
    const result = await api(path + "/draft", "PUT", design, revision);
    revision = result.revision;
    board.revision = revision;
    board.design = result.design ?? JSON.parse(sent);
    dirty = sent !== JSON.stringify(design);
    if(!dirty)recovery.remember();
    draw();
    if (dirty) throw Error('There are newer edits. Save again before publishing.');
  }
  async function publish() {
    let published=false;
    await write(async()=>{ published=await confirmPublication(); });
    if(published&&!signal.aborted)go("overview/" + id);
  }
  async function confirmPublication() {
    if (dirty) await save();
    const impact=live?publicationImpact(await api("/views?dashboard="+id),pages,metrics):"";
    if(signal.aborted)return false;
    /** @type {Item[]} */
    const before = live?.design.pages || [];
    const exposed = new Set();
    for(const p of pages) for(const s of p.sections) for(const w of readingSlots(s.widgets))
      exposed.add(metric(w).name+" v"+w.metricVersion);
    const added = pages.filter((p) => !before.some((b) => b.id === p.id));
    const removed = before.filter((p) => !pages.some((b) => b.id === p.id));
    const modified = pages.filter((p) =>
      before.some(
        (b) => b.id === p.id && JSON.stringify(p) !== JSON.stringify(b),
      ),
    );
    /** @param {Item[]} list */
    const names = (list) => list.map((p) => p.name).join(", ") || "None";
    /** @param {Item} design */
    const defaults=design=>{
      const start=design.pages.find((/** @type {Item} */ p)=>p.id===design.start)??design.pages[0];
      return "Start page — "+(start?.name||"None")+"\nDefault period — "+
        (design.from?design.from+" until "+design.to+" (exclusive)":"Rolling 30 days")+
        "\nPage order — "+names(design.pages);
    };
    if (
      confirm(
        (project.anonymousViewer
          ? "Publish to members? Visitors lose access to the previous revision until an administrator approves this one."
           : "Publish to project members?") + audienceSummary(design)+"\n"+defaults(design)+impact+
           (live&&defaults(live.design)!==defaults(design)?"\nPreviously\n"+defaults(live.design):"")+"\nAdded — " +
          names(added) +
          "\nChanged — " +
          names(modified) +
          "\nRemoved — " +
          names(removed) + "\nMetric versions — " + ([...exposed].join(", ") || "None") +
          (pages.some(p=>p.sections.some((/** @type {Item} */ s)=>s.widgets.some(
            (/** @type {Item} */ w)=>w.rightAxis||w.showGoal||w.comparePrevious||w.analysis||metric(w).aggregation==="ratioOfSums")))
            ?"\nReview targets, time calculations, reporting calendars and rate inputs before sharing.":""),
      )
    ) {
      await api(path + "/publish?audienceRevision=" + project.revision, "POST", undefined, revision);
      return true;
    }
    return false;
  }
  function download() {
    const link = document.createElement("a");
    link.download = "draft.json";
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(design, null, 2)]),
    );
    link.click();
    URL.revokeObjectURL(link.href);
  }
  function addPage() {
    const name = prompt("Page name", "Overview");
    if (!name) return;
    tab = { name, id: uid(), sections: [] };
    pages.push(tab);
    section = { name: "Summary", id: uid(), widgets: [] };
    tab.sections.push(section);
    selected = undefined;
    changed();
  }
  /** @param {Item} target */
  function addWidget(target) {
    const m = metrics[0];
    if (!m) return;
    selected = {
      id: uid(),
      title: m.name,
      type: "kpi",
      metricId: m.id,
      metricVersion: m.version,
      interval: "total",
      layout: { x: 0, y: bottom(target), width: 6, height: 3 },
    };
    section = target;
    target.widgets.push(selected);
    mode = "Data";
    changed();
    focusInspector();
  }
  /** @param {Item} w */
  function inspector(w) {
    const m = metric(w);
    const shownColor = w.color || widgetColor(w);
    /** @type {Item[]} */
    const dims = m.schema.fields.filter((/** @type {Item} */ f) =>
      m.dimensions.includes(f.key),
    );
    const second=w.rightAxis?metric(w.rightAxis):null;
    const shared=dims.filter(f=>!second||second.dimensions.includes(f.key)&&
      second.schema.fields.some((/** @type {Item} */ other)=>other.id===f.id));
    const fields = [["", "None"], ...shared.map((f) => [f.id, f.name])];
    /** @type {Item[]} */
    const sections = pages.flatMap((p) => p.sections);
    function hasDependents(){
      const linked=tab.sections.flatMap((/** @type {Item} */ s)=>s.widgets)
        .filter((/** @type {Item} */ item)=>item.record===w.id);
      if(!linked.length)return false;
      alert("Unlink this table first in "+linked.map((/** @type {Item} */ item)=>item.title).join(", ")+".");
      return true;
    }
    /** @param {boolean} copy */
    function transfer(copy) {
      const destination=document.querySelector("#destination select");
      const target=destination instanceof HTMLSelectElement?
        sections.find(s=>s.id===destination.value):undefined;
      if(!target){alert("Select a destination section.");return;}
      if(!copy&&section===target)return;
      if(target.widgets.length>=100||bottom(target)>1000){
        alert("This section has no more space. Choose a different destination.");
        return;
      }
      if(!tab.sections.includes(target)){
        if(!copy&&hasDependents())return;
        if(w.record&&!confirm("The linked table is on this page. Continue without the record link?"))return;
      }
      const moved = copy ? { ...structuredClone(w), tab:null, id: uid(), rightAxis:w.rightAxis?{...w.rightAxis,id:uid()}:null } : w;
      if (!copy)
        section.widgets = section.widgets.filter(
          (/** @type {Item} */ x) => x.id !== w.id,
        );
      if(!tab.sections.includes(target))moved.record=null;
      moved.layout = { ...w.layout, y: bottom(target) };
      target.widgets.push(moved);
      tab = pages.find((p) => p.sections.includes(target)) || tab;
      section = target;
      selected = moved;
      changed();
    }
    return html`<b>Widget properties</b>
      <label class="goal-option"><input type="checkbox" .checked=${autoPreview}
        @change=${(/** @type {Event} */e)=>{autoPreview=/** @type {HTMLInputElement} */(e.target).checked;}}>
        Live preview</label>
      <small>When enabled, complete field changes apply to this unsaved draft.</small>
      <button title="Keep a reusable widget in this editing session" @click=${()=>{
        const name=prompt("Preset name for this session",w.title)?.trim();
        if(!name||presets.has(name)&&!confirm("Replace this preset?"))return;
        presets.set(name,structuredClone(w));
        draw();
      }}>Save widget preset</button>
      <div class="tabs">
        ${["Data", "Display", "Filters"].map(
          (t) =>
            html`<button
              class=${mode === t ? "active" : ""}
              @click=${() => {
                mode = t;
                draw();
              }}
            >
              ${t}
            </button>`,
        )}
      </div>
      <form
        @change=${(/** @type {Event} */ event)=>{
          const field=/** @type {HTMLSelectElement} */(event.target);
          const hint=field.form?.querySelector(".chart-hint");
          if(autoPreview&&field.form){
            const form=field.form;
            const active=view.signal;
            window.clearTimeout(previewTimer);
            previewTimer=window.setTimeout(()=>{
              if(!active.aborted&&autoPreview&&pending&&form.isConnected&&form.checkValidity())form.requestSubmit();
            },350);
          }
          if(field.name==="type"&&hint&&field.form){
            hint.textContent=chartHint(field.value);
            const paired=field.value==="dualAxis";
            field.form.querySelector(".right-axis")?.toggleAttribute("hidden",!paired);
            const group=/** @type {HTMLSelectElement} */(field.form.elements.namedItem("group"));
            if(paired)group.value="";
            group.disabled=paired;
          }
        }}
        @input=${() => {
          window.clearTimeout(previewTimer);
          pending = true;
          document.querySelector(".status")?.classList.add("unapplied");
        }}
        @submit=${submit(ctx, async (d) => {
          if (mode === "Data") {
            const next = metrics[Number(d.metric)];
            const right=d.type==="dualAxis"&&d.rightAxis?metrics[Number(d.rightAxis)]:undefined;
            checkChart(d,next,right);
            if(w.type==="table"&&(d.type!=="table"||next!==m)&&hasDependents())return;
            if(w.tab&&["table","kpi"].includes(d.type))throw Error("Ungroup this chart before changing its type.");
            const resetFilters=!!right&&[w.filterField,w.localField,...(w.filters||[])].some(id=>id&&
              !right.schema.fields.some((/** @type {Item} */ f)=>f.id===id&&right.dimensions.includes(f.key)));
            if(resetFilters&&!confirm("These axes cannot share the current dimension filters. Clear them?"))return;
            if(w.annotations?.length&&(next!==m||right?.id!==w.rightAxis?.metricId||
              right?.version!==w.rightAxis?.metricVersion||w.groupBy!==(d.group||null)||
              w.interval!==d.interval||!["bar","line","stackedBar","heatmap","dualAxis"].includes(d.type))){
              if(!confirm("Changing these data bindings removes this chart’s events from the draft. Continue?"))return;
              w.annotations=null;
            }
            w.rightAxis=right?{id:w.rightAxis?.id||uid(),metricId:right.id,metricVersion:right.version}:null;
            if (next !== m||resetFilters) {
              w.filterField = null;
              w.filters = null;
              w.localField = null;
              w.localValue = null;
            }
            if(next!==m||w.groupBy!==(d.group||null)||w.type!==d.type||d.interval==="hour")w.detail=null;
            w.metricId = next.id;
            w.metricVersion = next.version;
            if(d.type!=="table"||next!==m||w.groupBy!==d.group)w.columns=null;
            if(next!==m||w.type!==d.type||w.interval!==d.interval)w.analysis=null;
            w.type = d.type;
            if(["table","dualAxis","quarterBar"].includes(w.type)||d.interval==="hour")w.record=null;
            if(!["month","total"].includes(d.interval))w.wholeMonths=false;
            if(next!==m||reportTypes.includes(w.type)||w.type==="stackedBar"||w.type==="heatmap"||right)w.showGoal=false;
            if(w.type!=="kpi")w.comparePrevious=false;
            if (w.type !== "kpi" && w.layout.width < minimum(w).width) {
              w.layout.width=minimum(w).width;
              w.layout.x=0;
              w.layout.y=bottom({widgets:section.widgets.filter((/** @type {Item} */ x)=>x!==w)});
            }
            if (w.type !== "kpi" && w.layout.height < 5) {
              const neighbors = section.widgets.filter(
                (/** @type {Item} */ x) => x.id !== w.id,
              );
              if (
                neighbors.some(
                  (/** @type {Item} */ x) =>
                    x.layout.y >= w.layout.y + w.layout.height &&
                    x.layout.y < w.layout.y + 5,
                )
              )
                w.layout.y = bottom({ widgets: neighbors });
              w.layout.height = 5;
            }
            w.interval = w.type === "kpi" ? "total" : d.interval;
            w.groupBy =
              w.type === "kpi" || !next.dimensions.includes(d.group)
                ? null
                : d.group || null;
            if(w.type!=="table"||w.interval!=="total"||!w.groupBy)w.ranking=null;
          } else if (mode === "Display") {
            const layout = {
              x: +d.x,
              y: +d.y,
              width: +d.width,
              height: +d.height,
            };
            if (
              Object.values(layout).some((n) => !Number.isInteger(n)) ||
              layout.x < 0 ||
              layout.y < 0 || layout.y > 1000 ||
              layout.width < minimum(w).width ||
              layout.height < minimum(w).height || layout.height > 40 ||
              layout.x + layout.width > 12 ||
              section.widgets.some((/** @type {Item} */ other) => {
                const a = other.layout;
                return (
                  w.id !== other.id &&
                  layout.x < a.x + a.width &&
                  a.x < layout.x + layout.width &&
                  layout.y < a.y + a.height &&
                  a.y < layout.y + layout.height
                );
              })
            )
              throw Error("Use a free position. Minimum "+minimum(w).width+" × "+minimum(w).height+" within 12 columns and height up to 40.");
            const limit=Number(d.rowLimit);
            if(d.ranking&&(!Number.isInteger(limit)||limit<1||limit>100))
              throw Error("Choose a row limit between 1 and 100.");
            const columns=d.columns?.trim()?d.columns.split("|").map((/** @type {string} */ c)=>c.trim()):null;
            if(columns&&(columns.length<2||columns.length>8||columns.includes("")||
              new Set(columns.map((/** @type {string} */ c)=>c.toLowerCase())).size!==columns.length))
              throw Error("Use two to eight distinct column names separated by |.");
            const analysis=w.rightAxis?null:readAnalysis(d,!!w.wholeMonths);
            if(d.detail&&d.record)throw Error("Choose a record table or a detail page.");
            if(analysis&&w.tab&&section.panel?.mode)
              throw Error("Ungroup this combined chart before changing its time analysis or calendar.");
            if(analysis&&w.type==="table"&&hasDependents())return;
            w.emptyDisplay=d.emptyDisplay||null;
            w.columns=columns;
            w.ranking=d.ranking?{sort:d.ranking,limit,highlight:!!d.highlight}:null;
            const [dashboard,page]=d.detail?.split("/")??[];
            if(dashboard&&d.record)throw Error("Choose a record table or a detail page.");
            w.detail=dashboard?{dashboard,page}:null;
            w.record=d.record||null;
            w.featured=!!d.featured;
            w.caption=d.caption?.trim()||null;
            if (d.color !== shownColor) w.color = d.color;
            Object.assign(w, { title: d.title, layout, showGoal:Boolean(d.showGoal),
              analysis, comparePrevious:d.analysis==="previous" });
          } else {
            if(d.wholeMonths&&(w.analysis?.weekdays||w.analysis?.holidays||w.analysis?.sparkline))
              throw Error("Remove the reporting calendar and sparkline before selecting whole months.");
            if (!!d.from !== !!d.to || (d.from && d.to <= d.from))
              throw Error("Choose both dates for a fixed period.");
            Object.assign(w, {
              filterField: d.filter || null,
              filters:shared.filter(f=>d["also-"+f.id]&&f.id!==d.filter).map(f=>f.id),
              localField: d.local || null,
              localValue: d.value || null,
              wholeMonths: !!d.wholeMonths,
              from: d.from || null,
              to: d.to || null,
            });
          }
          pending = false;
          changed();
        })}
      >
        ${mode === "Data"
          ? html`${select(
              "Metric version",
              "metric",
              metrics.map((m, i) => [String(i), m.name + " v" + m.version + " · " + m.unit]),
              String(metrics.indexOf(m)),
            )}
            ${select(
              "Widget type",
              "type",
              chartChoices,
              w.type,
            )}
            <small class="chart-hint">${chartHint(w.type)}</small>
            <div class="right-axis" ?hidden=${!w.rightAxis}>
              ${select("Right axis metric","rightAxis",[["","Choose a metric"],
                ...metrics.map((item,i)=>[String(i),item.name+" v"+item.version+" · "+item.unit])],
                w.rightAxis?String(metrics.indexOf(metric(w.rightAxis))):"")}
            </div>
            ${select(
              "Interval",
              "interval",
              ["total", "day", "week", "month", "hour"],
              w.interval,
            )}
            ${select(
              "Group by",
              "group",
              [["", "None"], ...dims.map((f) => [f.key, f.name])],
              w.groupBy, !!w.rightAxis,
            )}`
          : mode === "Display"
            ? html`${m.goal&&![...reportTypes,"stackedBar","heatmap","dualAxis"].includes(w.type)?html`<label class="goal-option">
                  <input type="checkbox" name="showGoal" .checked=${!!w.showGoal}>
                  Show target · ${targetLabel(m.goal,m.unit)}</label>`:""}
                ${analysisChoices(w,m).length?select(w.type==="kpi"?"Compare with":"Time calculation",
                  "analysis",[["","None"],...analysisChoices(w,m)],w.comparePrevious?"previous":w.analysis?.mode||""):""}
                ${w.type==="kpi"?html`<label class="goal-option">
                  <input type="checkbox" name="sparkline" .checked=${!!w.analysis?.sparkline}>
                  Daily trend</label>`:""}
                ${w.rightAxis?"":html`<details><summary>Reporting calendar</summary>
                  <div class="work-days">${days.map((day,i)=>html`<label class="goal-option">
                    <input type="checkbox" name=${"day"+i} .checked=${!w.analysis?.weekdays||w.analysis.weekdays.includes(i+1)}>
                    ${day}</label>`)}</div>
                  ${field("Exclude dates · YYYY-MM-DD, comma separated","holidays",w.analysis?.holidays?.join(", ")||"","text",false)}
                  <small>Days use the metric time zone. Moving averages use reported days within the selected period.</small>
                </details>`}
                ${select("When no values are available","emptyDisplay",
                  [["","Explain why"],["compact","Compact message"],["guidance","Suggest next steps"]],w.emptyDisplay||"")}
                ${rankingEditor(w)}
                ${w.type==="table"&&w.groupBy?html`
                  ${field("Record column names","columns",w.columns?.join(" | ")||"","text",false)}
                  <small>For groups formatted as Code · Description, enter Code | Description. Leave empty for one column.</small>`:""}
                ${w.rightAxis?"":detailPicker(published,w,dims,tab.id)}
                ${w.rightAxis||w.interval==="hour"||w.type==="table"?"":select("Open record table","record",
                  [["","None"],...tab.sections.flatMap((/** @type {Item} */ s)=>s.widgets.filter(
                    (/** @type {Item} */ other)=>other.type==="table").map((/** @type {Item} */ other)=>[other.id,other.title]))],w.record||"")}
                <label class="row"><input type="checkbox" name="featured" .checked=${!!w.featured}> Featured</label>
                ${field("Caption","caption",w.caption||"","text",false)}
                ${field("Widget title", "title", w.title)}${field(
                  "Color",
                  "color",
                  shownColor,
                  "color",
                )}
                ${w.color&&w.color.toLowerCase()!==widgetColor(w).toLowerCase()
                  ?html`<small>Using ${widgetColor(w)} for contrast in this theme.</small>`:""}
                <div class="row">
                  ${["x", "y", "width", "height"].map((k) =>
                    field(k, k, w.layout[k], "number"),
                  )}
                </div>`
            : html` ${select(
                "Linked filter",
                "filter",
                fields,
                w.filterField,
              )}${shared.length>1?html`<details><summary>Additional linked filters</summary>
                ${shared.map(f=>html`<label class="row"><input name=${"also-"+f.id} type="checkbox"
                  .checked=${w.filters?.includes(f.id)||false}>${f.name}</label>`)}
              </details>`:""}${select("Local field", "local", fields, w.localField)}
              ${field(
                "Local value",
                "value",
                w.localValue || "",
                "text",
                false,
              )}${field(
                "Fixed start",
                "from",
                w.from || "",
                "date",
                false,
              )}${field("Exclusive end", "to", w.to || "", "date", false)}
              ${["month","total"].includes(w.interval)?html`<label class="row"><input type="checkbox"
                name="wholeMonths" .checked=${!!w.wholeMonths}> Include whole months for monthly data</label>
                <small>Partial dates include the entire month. Fixed dates must start on month boundaries.</small>`:""}`}
        <button class="primary">Apply changes</button>
      </form>
      ${annotationEditor(w,signal,changed)}
      <hr />
      <div id="destination">
        ${select(
          "Destination",
          "destination",
          pages.flatMap((p) =>
            p.sections.map((/** @type {Item} */ s) => [
              s.id,
              p.name + " / " + s.name,
            ]),
          ),section.id,
        )}
      </div>
      ${w.tab?html`<small>Ungroup tabs to move or remove this chart.</small>`:""}
      <button ?disabled=${!!w.tab} @click=${() => transfer(false)}>Move widget</button
      ><button @click=${() => transfer(true)}>Copy widget</button>
      <button ?disabled=${!!w.tab}
        @click=${() => {
          if(hasDependents())return;
          section.widgets = section.widgets.filter(
            (/** @type {Item} */ x) => x !== w,
          );
          selected = undefined;
          changed();
        }}
      >
        Remove widget
      </button>`;
  }
  /** @param {Item[]} list @param {Item} item @param {string} kind */
  function orderButtons(list, item, kind) {
    if (list.length < 2) return "";
    const index = list.indexOf(item);
    return html`<div class="row">${[-1,1].map(delta=>html`
      <button ?disabled=${!list[index+delta]}
        aria-label=${"Move "+kind+" "+item.name+(delta<0?" up":" down")}
        @click=${()=>{
          list.splice(index,1);
          list.splice(index+delta,0,item);
          changed();
        }}>${delta<0?"↑":"↓"}</button>`)}</div>`;
  }
  function publicationChanged(){
    if (signal.aborted || draft) return;
    view.abort();
    show(html`${heading(design.name)}
      <div class="panel" role="alert">Publication changed. Refresh to see the new dashboard.
        <button class="primary" @click=${()=>{
          history.replaceState({ ...history.state,reloadPeriod:period }, "", location.href);
          ctx.refresh();
        }}>Reload dashboard</button>
      </div>`);
  }
  /** @type {Item[]} */
  const filterHistory=[];
  let linkNotice=fromView?"Saved view applied.":"";
  /** @param {Item} next */
  function applyFilters(next){
    if(!draft&&savedId(location.hash))ctx.replace?.(url(tab.id));
    if(!draft&&JSON.stringify(next)!==JSON.stringify(period)){
      filterHistory.push(period);
      if(filterHistory.length>20)filterHistory.shift();
    }
    period=next;
    linkNotice="";
    draw();
  }
  let expanded=false;
  /** @type {Item|undefined} */
  let readingsOnScreen;
  /** @param {boolean} [visibilityOnly] */
  function draw(visibilityOnly=false) {
    if (signal.aborted||denied) return;
  markOpening("harbor-metadata");
    if (pending) return;
    document.querySelector(".status")?.classList.remove("unapplied", "moved");
    view.abort();
    view = new AbortController();
    const editing = draft && !preview;
    const reader = {...ctx, explore:draft?undefined:explore, openRecords, signal:view.signal, refresh:draw, navigate:ctx.refresh, pin:restorePin,
      project:preview?{...project,role:"viewer"}:project, me:preview?{...ctx.me,preview:true}:ctx.me};
    restorePin=undefined;
    document.body.classList.toggle("viewer-preview",preview);
    const stacked = (preview&&device==="Mobile") || (editing && compactDesigner.matches) ||
      tab?.sections.some((/** @type {Item} */ s)=>s.widgets.some(undersized));
    const defaults = defaultPeriod();

    /** @type {Item[]} */
    const allSections = tab?.sections || [];
    const storageKey=["dashboard",ctx.me.id||ctx.me.name||"guest",project.id,id,tab?.id,preview].join("/");
    /** @param {string} key @param {string} fallback */
    const choice=(key,fallback)=>choices.get(storageKey+key)??sessionChoice(storageKey+key,fallback,draft);
    /** @param {string} key @param {string} value */
    function choose(key,value){
      choices.set(storageKey+key,value);
      rememberChoice(storageKey+key,value,draft);
      draw(!draft);
    }
    const hideTables=!editing&&!!tab?.tables&&choice("/tables",tab.tables)==="hidden";
    const compact=!!tab?.compact&&!editing;
    document.body.classList.toggle("report-mode",compact);
    const years=[...new Set(allSections.map(s=>s.year).filter(Boolean))].sort();
    const picked=years.length?Number(choice("/year","")):0;
    const year=years.includes(picked)?picked:years[0];
    const sections=allSections.filter(s=>(!hideTables||s.visibility!=="records")&&(editing||!s.year||s.year===year));
    const timezone=metric(allSections.find(s=>s.widgets.length)?.widgets[0]||{}).schema.timeZone||"UTC";
    /** @param {string} tableId @param {Item} selection */
    function openRecords(tableId,selection){
      const widget=allSections.flatMap(s=>s.widgets).find(w=>w.id===tableId&&w.type==="table");
      if(!widget)return;
      const allowed=new Set([widget.filterField,...(widget.filters||[]),widget.localField]);
      if(widget.from||Object.keys(selection).some(key=>key.startsWith("filter.")&&!allowed.has(key.slice(7)))){
        ctx.error(Error("The table cannot show this selection. Review its period and linked filters."));
        return;
      }
      const dialog=document.createElement("dialog");
      dialog.className="record-dialog";
      dialog.setAttribute("aria-label",widget.title);
      render(html`<div class="row heading"><h2>${widget.title}</h2><button @click=${()=>dialog.close()}>Close</button></div>
        <p>${selection.from} – ${inclusive(selection.to)}</p><div class="widget-body"></div>`,dialog);
      document.body.append(dialog);
      const controller=new AbortController();
      const close=()=>dialog.close();
      const current=view.signal;
      current.addEventListener("abort",close,{once:true});
      dialog.onclose=()=>{controller.abort();current.removeEventListener("abort",close);dialog.remove();};
      dialog.showModal();
      const body=/** @type {HTMLElement} */(dialog.querySelector(".widget-body"));
      fill(body,monitored(widget,signals||[]),metric(widget),reader,selection,draft?design:null,revision,controller.signal,publicationChanged,metrics,null);
    }
    /** @param {Item} s */
    const collapsed=s=>!editing&&s.visibility==="collapsed"&&choice("/open/"+s.id,"no")!=="yes";
    /** @type {Map<string,Item>} */
    const fields = new Map();
    /** @type {Map<string,string[]>} */
    const pendingFilters=new Map();
    for (const s of allSections)
      for (const w of s.widgets) for(const key of [w.filterField,...(w.filters||[])]) {
        const definition=metric(w);
        const f = definition.schema.fields.find(
          (/** @type {Item} */ f) => f.id === key,
        );
        if (!f) continue;
        if (!fields.has(f.id)||(!ctx.me.publicView&&!w.from)) {
          fields.set(f.id, {type:f.type,name:f.name, source:definition.schema.name||definition.name,
            key:f.key,metric:definition.key,version:w.metricVersion,
            from:ctx.me.publicView?undefined:w.from,to:ctx.me.publicView?undefined:w.to,
            publicChoices:ctx.me.publicView?new Map():null,
            enumerated:!!f.allowed?.length,choices:new Set(f.allowed||[])});
        }
        const sources=fields.get(f.id)?.publicChoices;
        if(sources){
          const scope=JSON.stringify([w.metricId,w.metricVersion,w.localField,w.localValue,w.from,w.to,w.wholeMonths]);
          sources.set(scope,{path:path+"/widgets/"+w.id+"/choices/"+f.id+"?publication="+revision,
            from:w.from,to:w.to});
        }
      }
    if(sharedHash){
      const restored=restoreFilters(sharedHash,tab?.id,fields,revision);
      sharedHash="";
      if(!restored)return reviewSelection();
      period=restored;
      linkNotice="Shared filters applied.";
    }
    if(!draft){
      if(useViews&&!validBindings(period,fields))return reviewSelection();
      const selectionScope={publication:revision,page:tab?.id,dashboard:id,account:ctx.me.id,
        view:source?.id,revision:source?.revision,wasDefault:!!source?.default};
      history.replaceState({...history.state,usePublished:undefined,pin:undefined,reloadPeriod:period,selectionScope},"",location.href);
    }
    const filtered=period.from!==defaults.from||period.to!==defaults.to||
      Object.keys(period).some(key=>key.startsWith("filter.")&&period[key]);
    const bindings=filterGroups(fields,period,!!tab?.syncFilters);
    /** @param {Item} widget @param {Item} metric @param {Item} point @param {Item} range */
    function explore(widget,metric,point,range){
      const next=crossFilter(bindings,period,widget,metric,point,range);
      const active=view.signal;
      return !next?null:()=>{
        if(active.aborted)return;
        applyFilters(next);
        document.getElementById("undo-filter")?.focus({preventScroll:true});
      };
    }
    async function share(){
      if(!confirm("The link includes selected dates and filter values. Share only with authorized readers."))return;
      const values=linkedPeriod(tab,period);
      const hash=fragment(values,tab.id);
      if(!restoreFilters(hash,tab.id,fields))
        throw Error("Check filter choices and use a date range of up to two years before sharing.");
      const link=location.origin+url(tab.id)+hash;
      try{
        await navigator.clipboard.writeText(link);
        const message=document.getElementById("share-result");
        if(message)message.textContent="Link copied. Recipients need dashboard access.";
      }catch{window.prompt("Copy this private link",link);}
    }
    /** @param {Item} widget */
    function scope(widget){
      const labels=scopeLabels(widget,bindings,period);
      if(widget.localField){
        const field=metric(widget).schema.fields.find((/** @type {Item} */ f)=>f.id===widget.localField);
        labels.push("Local "+(field?.name||"filter")+" = "+widget.localValue);
      }
      return labels;
    }
    const alertHost=document.createElement("div");
    function renderSummary(late=false){
      const changes=relevant(signals||[],readingSlots(tab?.sections.flatMap((/** @type {Item} */s)=>s.widgets)||[]));
      const incidents=changes.filter(m=>m.kind==="active");
      const past=changes.filter(m=>m.kind!=="active").sort((a,b)=>b.day.localeCompare(a.day));
      /** @param {Item} m */
      const changeLabel=m=>html`<li><strong>${metrics.find(x=>x.id===m.metric&&x.version===m.version)?.name} v${m.version}</strong>
        · ${m.severity} · ${m.kind==="active"?"active since":m.kind==="resolve"?"resolved":m.kind} ${m.day}
        ${m.kind==="active"?` · evaluated through ${m.evaluatedDay}`:""}</li>`;
      render(html`
        ${signals===undefined?html`<small role="status">Checking metric alerts…</small>`:""}
        ${signals===null?html`<small role="status">Alert status unavailable. Reload to try again.</small>`:""}
        ${changes.length?html`<details class="monitor-summary">
          <summary>${incidents.length?html`<strong class="incident-count">${incidents.length} active</strong>`:""}
            Metric alerts · All groups · ${past.length} recent changes</summary>
          ${late?html`<button @click=${()=>draw(true)}>Show on charts</button>`:""}
          <p>Dashboard filters do not change these alerts. Latest 25 changes per metric.</p>
          ${incidents.length?html`<h3>Active incidents</h3><ul>${incidents.map(changeLabel)}</ul>`:""}
          ${past.length?html`<h3>Recent changes</h3><ul>${past.map(changeLabel)}</ul>`:""}
          ${edit?html`<a href=${"#"+project.id+"/health/alerts"}>Open alert center</a>`:""}
        </details>`:""}
      `,alertHost);
      alertHost.hidden=signals!=null&&!changes.length;
    }
    refreshAlerts=()=>{
      if(denied){
        view.abort();
        show(html`<p role="alert">Access changed. Reload the dashboard.</p>`);
      }else renderSummary(true);
    };
    renderSummary();
    show(
      html`${heading(
          compact?tab.name:design.name,
          html`${editing && project.anonymousViewer ? html`<strong class="public-badge">Visitor approval required after publication</strong>` : ""}
            <small class="status"
              >${draft
                ? preview
                  ? "Viewer preview"
                  : dirty
                    ? "Unsaved changes"
                    : "Draft · r" + revision
                : "Published · " + date(board.publishedAt) + (ctx.me.publicView?" · Public":"")}</small
            >
            ${!draft&&tab&&!ctx.me.demo&&!ctx.me.publicView&&!project.archived
              ?html`<button @click=${()=>run(async()=>{
                const {openReports,unapplied}=await import("./workspace.js");
                const form=/** @type {HTMLFormElement|null} */(document.getElementById("board-period"));
                if(!form||view.signal.aborted)return;
                const widgets=allSections.flatMap(s=>s.widgets);
                const keys=[...bindings.keys()];
                const scope=coverage(widgets,bindings,true).map((field,index)=>({
                  ...field,value:period["filter."+keys[index]]
                }));
                const pending=unapplied(period,new FormData(form),pendingFilters);
                const resolve=(/** @type {boolean} */ apply)=>{
                  if(!pending||view.signal.aborted)return;
                  if(!apply){draw();return;}
                  expanded=true;
                  form.parentElement?.removeAttribute("hidden");
                  form.requestSubmit();
                };
                const capture={revision,period:linkedPeriod(tab,period),page:tab,name:board.design.name,
                  scope,pending,resolve,fixed:widgets.filter(w=>w.from)};
                await openReports(ctx,id,tab.id,undefined,capture);
              })}>Report editions</button>`:""}
            ${editing
              ? html`<div class="row board-actions">
                <button id="undo-edit" ?disabled=${!edits?.canUndo()} @click=${()=>restoreEdit(-1)}>Undo</button>
                <button id="redo-edit" ?disabled=${!edits?.canRedo()} @click=${()=>restoreEdit(1)}>Redo</button>
                <button @click=${()=>{ ctx.refresh(); }}>Reload draft</button>
          <button @click=${()=>run(async()=>{
                if(pending||dirty)throw Error("Save or reload the current changes first.");
                await recovery.list();
              })}>Publication history${!dirty&&recovery.local()?" · Local copy":""}</button>
              <button @click=${download}>Save local copy</button
                  ><button @click=${() => run(() => write(save))}>Save draft</button>
                  <button
                    @click=${() => {
                      preview = true;
                      draw();
                    }}
                  >
                    Preview as viewer</button
                  ><button class="primary" @click=${() => run(publish)}>
                    Publish
                  </button></div>`
              : draft
                ? html`<button
                    @click=${() => {
                      preview = false;
                      draw();
                    }}
                  >
                    Back to designer
                  </button>`
                : edit
            ? html`<button @click=${() => go("design/" + id + (tab ? "/" + tab.id : ""))}>
                      Edit dashboard
                    </button>`
                  : ""}`,
        )}
        ${alertHost}
        ${!draft&&history.state?.detail?html`<button class="back-source" @click=${()=>history.back()}>Back to source</button>`:""}
        ${compact&&!draft&&!ctx.me.publicView?html`<details class="report-download">
          <summary>Export report</summary><div class="row">
            <button @click=${()=>run(()=>report(false))}>Visible readings CSV</button>
            <button @click=${()=>run(()=>report(true))}>Include hidden records and tabs</button>
          </div></details>`:""}
        ${preview?html`<p class="preview-scope">Draft layout only. Navigation and account actions are hidden.
          After publishing, open <a href=${projectPath(project.slug)} target="_blank" rel="noopener">project dashboards</a>
          in a private window and sign in as a viewer to check permissions and report actions.</p>
          <div class="row preview-width" role="group" aria-label="Preview width">
          ${["Desktop","Tablet","Mobile"].map(size=>html`<button aria-pressed=${device===size}
            @click=${()=>{device=size;draw();}}>${size}</button>`)}
          <small>Canvas · ${device==="Desktop"?"reader width":device==="Tablet"?"up to 820 px":"up to 390 px"}</small>
        </div>`:""}
        ${tab?.subtitle&&!editing?html`<p class="subtitle">${tab.subtitle}</p>`:""}
        ${editing&&tab?html`<details class="page-options">
          <summary>Page settings · ${tab.name}</summary><div class="row">
          <label><input type="checkbox" .checked=${!!tab.compact}
            @change=${()=>{tab.compact=!tab.compact;changed();}}> Compact report</label>
          <label><input type="checkbox" .checked=${!!tab.syncFilters}
            @change=${()=>{tab.syncFilters=!tab.syncFilters;changed();}}> Share filters with matching field keys</label>
          <label>Page description<input maxlength="160" .value=${tab.subtitle||""}
            @change=${(/** @type {Event} */e)=>{tab.subtitle=/** @type {HTMLInputElement} */(e.target).value.trim()||null;changed();}}></label>
          <label>Record tables
          <select .value=${tab.tables||""} @change=${(/** @type {Event} */e)=>{
            tab.tables=/** @type {HTMLSelectElement} */(e.target).value||null;changed();
          }}><option value="">Always visible</option><option value="hidden">Hidden by default</option>
            <option value="shown">Shown by default</option></select></label></div></details>`:""}
        ${!editing&&years.length?html`<label class="year-select">Planning year<select @change=${(/** @type {Event} */e)=>
          choose("/year",/** @type {HTMLSelectElement} */(e.target).value)}>
          ${years.map(y=>html`<option .selected=${year===y}>${y}</option>`)}
        </select></label>`:""}
        ${compact&&!years.length?html`<div class="period-tools">
          ${[0,1,3,6].map(n=>{
            const range=monthWindow(n,timezone);
            return html`<button aria-pressed=${range.from===period.from&&range.to===period.to}
              @click=${()=>{expanded=false;applyFilters({...period,...range});}}>
              ${n===0?"This month":n===1?"Last month":"Last "+n+" months"}</button>`;
          })}
          <button @click=${()=>{expanded=true;draw();}}>Custom range</button>
        </div>`:""}
        ${!editing?html`<div class="report-bar" ?hidden=${!compact&&!tab?.tables}>
          ${compact?html`<button aria-expanded=${expanded} @click=${()=>{expanded=!expanded;draw();}}>
            Filters ${expanded?"▴":"▾"}</button>
            <span>${years.length?year:period.from+" – "+inclusive(period.to)}
            ${[...bindings].map(([key,f])=>period["filter."+key]?" · "+f.label+" = "+describe(period["filter."+key]):"")}</span>`:""}
          ${tab?.tables&&allSections.some(s=>s.visibility==="records")?html`
            <label class="table-switch"><input type="checkbox" .checked=${hideTables}
              @change=${()=>choose("/tables",hideTables?"shown":"hidden")}> Hide tables</label>`:""}
        </div>`:""}
        <div ?hidden=${compact&&!expanded}><form id="board-period"
          class="row"
          @submit=${submit(ctx, async (d) => {
            if (d.from >= d.to) throw Error("End must be after start.");
            const next=/** @type {Item} */(d);
            for(const [key,values] of pendingFilters)
              next[key]=values.length>1?values:values[0]||"";
            applyFilters(next);
          })}
        >
          ${field("From", "from", period.from, "date")}${field(
            "Until (exclusive)",
            "to",
            period.to,
            "date",
          )}
          ${[...bindings].map(([key, filter]) =>
            filterControl("filter."+key,filter,period,api,pendingFilters,view.signal),
          )}
          <button class="primary">Apply filters</button>

          ${filtered ? html`<button type="button" @click=${() => {
            applyFilters(defaultPeriod());
          }}>Reset filters</button>` : ""}
          ${editing
            ? html`<button
                type="button"
                @click=${() => {
                  design.from = period.from;
                  design.to = period.to;
                  changed();
                }}
              >
                Set default period
              </button>`
            : ""}
        </form>
        ${editing&&bindings.size?html`<details class="link-coverage">
          <summary>Filter coverage · ${bindings.size} filters</summary>
          ${coverage(allSections.flatMap(s=>s.widgets),bindings,true).map(f=>html`<div>
            <meter min="0" max=${f.total} value=${f.linked}></meter>
            <strong>${f.label}</strong> · ${f.linked} of ${f.total} linked
            ${f.missing?.length?html`<small>Unlinked · ${f.missing.join(", ")}</small>`:""}
          </div>`)}
        </details>`:""}
        ${!draft&&tab?html`<div class="explore-row" aria-label="Current selection">
          ${filtered&& (period.from!==defaults.from||period.to!==defaults.to)?html`<button
            aria-label="Restore default dates" @click=${()=>applyFilters({...period,from:defaults.from,to:defaults.to})}>
            ${period.from} – ${inclusive(period.to)} ×</button>`:""}
          ${[...bindings].map(([key,f])=>period["filter."+key]?html`<button
            title="Remove filter" @click=${()=>{
              const next={...period};
              for(const id of f.ids)delete next["filter."+id];
              applyFilters(next);
            }}>${f.label} · ${describe(period["filter."+key])} ×</button>`:"")}
          ${filterHistory.length?html`<button id="undo-filter" @click=${()=>{
            period=filterHistory.pop()||defaults;linkNotice="";draw();
          }}>Undo filter</button>`:""}
          ${ctx.me.publicView||!ctx.boardName?"":html`<button @click=${()=>ctx.run(share)}>Copy filtered link</button>`}
          ${viewMenu?viewMenu(tab,linkedPeriod(tab,period),mine.get(id+"/"+tab.id)):
            useViews?html`<small role="status">Saved views unavailable. Reload to try again.</small>`:""}
          <small id="share-result" role="status" aria-live="polite">${linkNotice}</small>
        </div>`:""}
        ${draft&&filtered?html`<small class="effective-period">Applied · ${period.from} – ${inclusive(period.to)}
          ${[...bindings].map(([key,f])=>period["filter."+key]?" · "+f.label+" = "+describe(period["filter."+key]):"")}
        </small>`:""}
        ${editing
          ? ""
          : html`<div class="tabs page-tabs">
              ${pages.map(
                (p) =>
                  html`<button
                    aria-pressed=${p === tab}
                    class=${p === tab ? "active" : ""}
                    @click=${() => switchPage(p)}
                  >
                    ${p.name}
                  </button>`,
              )}
            </div>`}
        <div class=${editing ? "designer" : ""}>
          ${editing
            ? html`<details class="tree" ?open=${!compactDesigner.matches||!tab}>
                <summary>Pages · ${pages.length}</summary>
                <div class="page-commands">${pages.map(
                  (p) =>
                    html`<button
                      aria-pressed=${p === tab}
                      class=${p === tab ? "active" : ""}
                      @click=${() => switchPage(p)}
                    >
                      ${p.name}
                    </button>`,
                )} <button @click=${addPage}>+ Add page</button>${tab
                  ? html` <button
                        @click=${() => {
                          tab.name = prompt("Page name", tab.name) || tab.name;
                          changed();
                        }}
                      >
                        Rename page
                      </button>
                      <button
                        @click=${() => {
                          design.start = tab.id;
                          changed();
                        }}
                      >
                        Set start page
                      </button>
                      <button
                        @click=${() => {
                          if (confirm("Remove page?")) {
                            pages.splice(pages.indexOf(tab), 1);
                            if (design.start === tab.id) design.start = null;
                            tab = pages.find(p => p.id === design.start) || pages[0];
                            section = tab?.sections[0];
                            selected = undefined;
                            changed();
                          }
                        }}
                      >
                        Remove page
                      </button>
                      <button ?disabled=${pages.length>=50} @click=${()=>duplicate()}>Duplicate page</button>
                      ${orderButtons(pages, tab, "page")}
                      <b>Sections</b>${sections.map(
                        (s) =>
                          html`<button
                            @click=${() => {
                              s.name =
                                prompt("Section title", s.name) || s.name;
                              changed();
                            }}
                          >
                            ${s.name}
                          </button>
                          ${orderButtons(sections, s, "section")}
                          <button ?disabled=${s.widgets.length > 0||!!s.blocks?.length}
                            title="Move or remove widgets and content before removing a section"
                            @click=${() => {
                              if (!confirm("Remove empty section?")) return;
                              sections.splice(sections.indexOf(s),1);
                              section = sections[0];
                              changed();
                            }}>Remove section</button>`,
                      )}
                      <button
                        @click=${() => {
                          const name = prompt("Section title");
                          if (name) {
                            sections.push({ id: uid(), name, widgets: [] });
                            changed();
                          }
                        }}
                      >
                        + Add section
                      </button>`
                  : ""}
              </div></details>`
            : ""}
          <div class="canvas" data-device=${preview?device:""}>
            ${!tab ? html`<p class="empty">Add a page to begin.</p>` : ""}
            ${sections.map(
              (s) =>
                html`<div class="row">
                    <h2>${!editing&&s.visibility==="collapsed"?html`<button aria-expanded=${!collapsed(s)}
                      @click=${()=>choose("/open/"+s.id,collapsed(s)?"yes":"no")}>${collapsed(s)?"▸":"▾"} ${s.name}</button>`:s.name}</h2>
                    ${editing?html`<label>Visibility<select .value=${s.visibility||""}
                      @change=${(/** @type {Event} */e)=>{s.visibility=/** @type {HTMLSelectElement} */(e.target).value||null;changed();}}>
                      <option value="">Always visible</option><option value="records">Record tables</option>
                      <option value="collapsed">Collapsible</option></select></label>`:""}
                    ${editing?html`<label>Planning year<input type="number" min="1" max="9999" .value=${String(s.year||"")}
                      @change=${(/** @type {Event} */e)=>{s.year=Number(/** @type {HTMLInputElement} */(e.target).value)||null;changed();}}></label>`:""}
                    ${editing?html`<details class="section-tools"><summary>Section tools</summary>
                      <div class="row">
                        <button @click=${()=>duplicate(s)}>Duplicate section</button>
                        <button ?disabled=${s.widgets.length<1}
                          title="Place widgets in rows, preserving size and reading order"
                          @click=${()=>run(async()=>{align(s.widgets);changed();})}>Align widgets</button>
                        ${presets.size?html`<label>Insert widget preset
                          <select ?disabled=${s.widgets.length>=100} @change=${(/** @type {Event} */e)=>{
                            const dropdown=/** @type {HTMLSelectElement} */(e.target);
                            const name=dropdown.value;dropdown.value="";reuse(s,name);
                          }}><option value="">Choose preset</option>${[...presets.keys()].map(name=>
                            html`<option .value=${name}>${name}</option>`)}</select></label>`:""}
                      </div></details>`:""}
                    ${editing?panelEditor(s,signal,changed):""}
                    ${editing?addContent(ctx,s,published,changed):""}
                    ${editing
                      ? metrics.length
                        ? html`<button ?disabled=${s.widgets.length>=100||bottom(s)>1000} @click=${() => addWidget(s)}>
                            + Add widget
                          </button>`
                        : html`<p>Define a metric first.</p>`
                      : ""}
                  </div>
                  ${collapsed(s)?"":html`${content(ctx,s,"above",published,editing?changed:undefined)}
                  <div class="grid-stack" id=${"grid-" + s.id}></div>
                  ${content(ctx,s,"below",published,editing?changed:undefined)}`}`,
            )}
          </div>
          ${editing&&selected?html`<div class="inspector">${inspector(selected)}</div>`:""}
        </div>`,
    );
    const allSlots=readingSlots(allSections.flatMap(s=>s.widgets));
    /** @param {Item} s @returns {Item[]} */
    const visible=s=>editing||!s.panel||s.panel.mode?s.widgets:panelWidgets(s,choice("/tab/"+s.id,""));
    const pageWidgets=sections.filter(s=>!collapsed(s)).flatMap(visible);
    const slots=readingSlots(pageWidgets);
    performance.clearMarks("harbor-data");
    performance.clearMarks("harbor-plots");
    performance.clearMarks("harbor-degraded");
    let received=0,painted=0;
    const signalForPage=view.signal;
    const receivedData=()=>{
      if(++received===pageWidgets.length&&!signalForPage.aborted)performance.mark("harbor-data");
    };
    const plotted=()=>{
      if(++painted!==pageWidgets.length||signalForPage.aborted)return;
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        if(!signalForPage.aborted)
          performance.mark(document.querySelector(".widget-body[data-degraded]")?"harbor-degraded":"harbor-plots");
      }));
    };
    const pageId=tab?.id;
    /** @param {Item[]} requested */
    function loadReadings(requested){
      return readPage(requested,visibleRequest(allSlots,requested,(start,count)=>{
      const url=seriesPath(path,pageId,period,revision,allSlots.length,start,count,draft);
      return api(url,draft?"POST":"GET",draft?design:undefined,draft?revision:undefined,signalForPage)
        .catch(error=>{
          if(!draft&&error.status===412&&!signalForPage.aborted)publicationChanged();
          throw error;
        });
      }),widget=>metric(widget).schema.id,signalForPage);
    }
    const previous=visibilityOnly===true?readingsOnScreen:undefined;
    readingsOnScreen=undefined;
    const readings=pageId?visibleReadings(slots,previous,loadReadings,
      widget=>metric(widget).schema.id,signalForPage):null;
    readings?.then(data=>{
      if(!draft&&!signalForPage.aborted&&!data.failure)readingsOnScreen=data;
    });
    /** @param {boolean} includeHidden */
    async function report(includeHidden){
      if(!readings||draft||signalForPage.aborted)return;
      const all=exportWidgets(allSections,year,pageWidgets,includeHidden);
      const data=await (includeHidden?loadReadings(readingSlots(all)):readings);
      if(!signalForPage.aborted)exportReport(all,data,revision);
    }
    if(bindings.size)readings?.then(data=>{
      if(signalForPage.aborted)return;
      for(const widget of pageWidgets){
        if(!widget.groupBy)continue;
        const field=metric(widget).schema.fields.find((/** @type {Item} */ f)=>f.key===widget.groupBy);
        const choices=fields.get(field?.id)?.choices;
        if(choices)for(const point of data[widget.id]?.points||[]){
          if(choices.size>=2000)break;
          if(point.group)choices.add(point.group);
        }
      }
    });
    for (const s of sections) {
      const node = document.getElementById("grid-" + s.id);
      if (!node) continue;
      node.replaceChildren();
      node.className = !editing&&!stacked ? "published-grid" : "grid-stack" + (stacked ? " mobile" : "");
      node.removeAttribute("style");
      const widgets = [...visible(s)].sort(
        (a, b) => a.layout.y - b.layout.y || a.layout.x - b.layout.x,
      );
      const combined=!editing&&s.panel?.mode;
      const members=widgets.filter(w=>w.tab);
      for (const w of widgets) {
        if(combined&&w.tab&&members[0]!==w)continue;
        const item = document.createElement("div");
        item.className = stacked||!editing ? "" : "grid-stack-item";
        const context=combined&&w.tab?[...new Set(members.flatMap(scope))]:scope(w);
        if(!editing&&!stacked){
          const {x,y,width,height}=w.layout;
          item.style.gridColumn=(x+1)+" / span "+width;
          item.style.gridRow=(y+1)+" / span "+height;
        }
        for (const [k, v] of Object.entries({
          x: w.layout.x,
          y: w.layout.y,
          w: w.layout.width,
          h: w.layout.height,
          "min-w": minimum(w).width,
          "min-h": minimum(w).height,
          id: w.id,
        }))
          item.setAttribute("gs-" + k, String(v));
        render(
          html`<div
            class=${"grid-stack-item-content " + (w.featured?"featured ":"") +
            (editing && w === selected ? "selected" : "")}
          >
            <div class="widget-title">

              <span>${!editing&&w.tab?s.panel?.title||w.title:w.title}${context.length?html`<small class="widget-scope">
                ${context.map(label=>html`<span>${label}</span>`)}</small>`:""}</span>
              ${editing||!document.fullscreenEnabled?"":html`<button class="expand-widget"
                aria-label=${"Toggle full screen for "+w.title} title="Full screen · Esc to exit"
                @click=${(/** @type {MouseEvent} */ event)=>{
                  const box=/** @type {HTMLElement} */(event.currentTarget).closest(".grid-stack-item-content");
                  ctx.run(async()=>{
                    if(document.fullscreenElement)await document.exitFullscreen();
                    else await box?.requestFullscreen();
                  });
                }}><span aria-hidden="true">⛶</span></button>`}
              ${!editing&&w.tab&&!combined?panelBar(s,w,value=>choose("/tab/"+s.id,value)):""}
              ${editing
                ? html`<button
                    @click=${() => {
                      selected = w;
                      section = s;
                      mode = "Data";
                      draw();
                      focusInspector();
                    }}
                  >
                    Edit
                  </button>`
                : ""}
            </div>
            <div class="widget-body"></div>
          </div>`,
          item,
        );
        node.append(item);
        const body = /** @type {HTMLElement} */ (
          item.querySelector(".widget-body")
        );
        if(!editing&&w.tab&&!combined){
          body.id="panel-"+s.id;
          body.setAttribute("role","tabpanel");
          body.setAttribute("aria-labelledby","tab-"+w.id);
          if(s.panel.help){
            const hint=document.createElement("small");
            hint.textContent=s.panel.help;
            body.after(hint);
          }
        }
        const requestSignal = view.signal;
        if(combined&&w.tab&&readings){
          const ordered=visible(s).filter(w=>w.tab);
          body.classList.add("combined-report");
          Promise.all([readings,import("./report-plot.js")]).then(([data,plot])=>{
            if(requestSignal.aborted)return;
            try{
              const panel=compatiblePanel(s.panel,ordered,ordered.map(metric));
              plot.combine(body,panel,ordered,data,widgetColor,requestSignal);
              const tools=document.createElement("details");
              tools.className="combined-tools";
              const stale=ordered.some(w=>data[w.id].stale);
              render(html`<summary>Series details and CSV${stale?" · Stale data":""}</summary>
                ${s.panel.totals&&!panel.totals?html`<p>Totals unavailable for non-additive series.</p>`:""}
                ${ordered.map(member=>{
                  const reading=data[member.id];
                  return html`<div class="row"><strong>${member.tab}</strong>
                    <small>${reading.stale?"Stale · ":""}Last delivery ${date(reading.lastImportedAt)}</small>
                    ${explain(reader,member,metric(member),reading,revision,preview?ordered.map(metric):metrics)}</div>`;
                })}`,tools);
              body.after(tools);
            }catch(error){
              body.textContent=error instanceof Error?error.message:"Cannot combine these readings.";
              body.dataset.degraded="true";
            }
            for(const member of ordered){receivedData();plotted();}
          });
          continue;
        }
        queueMicrotask(() =>
          !requestSignal.aborted && fill(body, monitored(w,signals||[]), metric(w), reader, period, draft ? design : null, revision, requestSignal, publicationChanged, preview ? metrics.filter(m=>pages.some(p=>p.sections.some(
              (/** @type {Item} */ s)=>readingSlots(s.widgets).some((/** @type {Item} */ item)=>
                item.metricId===m.id&&item.metricVersion===m.version)))) : metrics, readings,receivedData).then(plotted),
        );
      }
      if (editing && !stacked && designer) {
        const grid = designer.GridStack.init(
          {
            column: 12,
            mode: "float",
            staticGrid: !editing,
            handle: ".widget-title",
            cellHeight: 68,
            margin: 6,
            animate: false,
          },
          node,
        );
        if (grid) {
          view.signal.addEventListener("abort", () => grid.destroy(false), {
            once: true,
          });
          if (editing)
            grid.on("change", (_e, nodes) => {
              for (const n of nodes) {
                const w = widgets.find((w) => w.id === n.id);
                if (w) w.layout = { x: n.x, y: n.y, width: n.w, height: n.h };
                if(w&&w===selected&&mode==="Display"){
                  for(const key of ["x","y","width","height"]){
                    const input=document.querySelector(".inspector input[name="+key+"]");
                    if(input instanceof HTMLInputElement)input.value=String(w.layout[key]);
                  }
                }
              }
              checkpoint();
              document.querySelector(".status")?.classList.add("moved");
            });
        }
      }
    }
  }
  draw();
}
