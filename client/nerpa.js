import {keyed} from "lit-html/directives/keyed.js";
import {html,render} from "./ui.js";
import {guideTopics,pageTopic,topics} from "./nerpa-topics.js";

/** @param {Element} dialog */
function dialogTopic(dialog) {
  if (dialog.querySelector("output[data-calculation=error]")) return "retry";
  const ready = dialog.querySelector("output[data-calculation=complete]");
  if (dialog.matches(".access-guide")) return "accessCheck";
  if (dialog.matches(".metric-preview")) return ready ? "result" : "preview";
  if (dialog.matches(".explain")) return "info";
  if (dialog.matches(".metric-comparison")) return ready ? "difference" : "compare";
  if (dialog.matches(".edition-dialog")) {
    if (dialog.querySelector(".change-summary,.edition-picker")) return "changes";
    return dialog.querySelector(".edition-tabs") ? "edition" : "history";
  }
  return "";
}

/** In-memory help for one workspace route. Never query field values or submit actions.
 * @param {Document} doc @param {import("./ui.js").Context} ctx
 * @param {{open:boolean}} state @param {string[]} paths @param {boolean} admin */
export function connectNerpa(doc,ctx,state,paths,admin) {
  const host = doc.getElementById("nerpa-slot");
  const region = doc.getElementById("content");
  if (!host || !region) return;
  const slot = host;
  const content = region;
  const {signal} = ctx;
  const keys = guideTopics(paths,!!ctx.me.portal,!ctx.project.archived && !ctx.me.demo);
  const page = pageTopic(ctx.page,ctx.id,admin,keys,ctx.sub);
  const launcher = doc.createElement("button");
  launcher.type = "button";
  launcher.className = "nerpa-launch";
  launcher.setAttribute("aria-label","Nerpa guide");
  launcher.title = "Nerpa · Help and guided tips";
  launcher.setAttribute("aria-controls","nerpa-guide");
  render(html`<img src="/nerpa.webp" alt="" width="40" height="40"><span>Guide</span>`,launcher);
  const panel = doc.createElement("section");
  panel.id = "nerpa-guide";
  panel.setAttribute("aria-label","Nerpa’s guide");
  panel.tabIndex = -1;
  slot.append(launcher,panel);
  let pageSelection = page;
  let pageStep = 0;
  let current = page;
  let step = 0;
  /** @type {Element|null} */
  let modal = null;
  /** @type {HTMLElement|null} */
  let marked = null;
  let frame = 0;
  const area = new MutationObserver(records=>{
    if (records.some(record=>!panel.contains(record.target))) schedule();
  });
  const dialogs = new MutationObserver(schedule);
  dialogs.observe(doc.body,{childList:true});
  // Scope DOM tracking to open help and native dialogs. Ignore chart repaint attributes.
  function watch() {
    area.disconnect();
    if (modal) area.observe(modal,{childList:true,subtree:state.open,attributes:true,attributeFilter:["open","data-calculation"]});
    else if (state.open) area.observe(content,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden","open"]});
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(()=>{
      frame = 0;
      if (!signal.aborted) sync();
    });
  }
  function clearMark() {
    marked?.classList.remove("nerpa-target");
    marked = null;
  }
  function sync() {
    const top = Array.from(doc.querySelectorAll("dialog[open]")).at(-1);
    const head = top?.querySelector(".metric-heading,.edition-head");
    const next = top && head ? top : null;
    const topic = next ? dialogTopic(next) || pageSelection : pageSelection;
    if (next !== modal || topic !== current) {
      if (!modal) pageStep = step;
      modal = next;
      current = topic;
      step = modal ? 0 : pageStep;
      watch();
    }
    // A native dialog makes the rest of the document inert. Keep help in its focus scope.
    if (modal && head) {
      if (launcher.parentElement !== head) head.insertBefore(launcher,head.lastElementChild);
      if (head.nextElementSibling !== panel) head.after(panel);
    } else if (launcher.parentElement !== slot) slot.append(launcher,panel);
    draw();
  }
  function toggle() {
    state.open = !state.open;
    watch();
    sync();
    if (state.open) {
      if (modal) modal.scrollTop = 0;
      panel.focus({preventScroll:true});
    } else launcher.focus({preventScroll:true});
  }
  launcher.onclick = toggle;
  doc.addEventListener("keydown",event=>{
    if (event.key !== "Escape" || !state.open || event.defaultPrevented || doc.querySelector("#root.open") ||
        (doc.querySelector("dialog[open]") && !modal) ||
        (event.target instanceof Element && event.target.closest(".plot,[popover]"))) return;
    event.preventDefault();
    event.stopPropagation();
    toggle();
  },{signal,capture:true});

  /** @param {string} key @param {number} index */
  function choose(key,index) {
    if (!modal) pageSelection = key;
    current = key;
    step = index;
    draw();
    panel.scrollTop = 0;
    if (!panel.contains(doc.activeElement)) panel.focus({preventScroll:true});
  }
  function locate() {
    if (!marked) return;
    marked.scrollIntoView({block:"center",inline:"nearest"});
    if (marked.matches("button,a,input,select,summary,[tabindex]")) marked.focus({preventScroll:true});
  }
  function draw() {
    panel.hidden = !state.open;
    launcher.setAttribute("aria-expanded",String(state.open));
    slot.classList.toggle("guiding",state.open && !modal);
    if (!state.open) {
      clearMark();
      return;
    }
    const topic = topics[current];
    const tips = current === "overview" && (ctx.me.demo || ctx.me.preview)
      ? topic.tips.slice(0,1) : topic.tips;
    const [pose,title,description,selector] = tips[step];
    const scope = modal || content;
    const target = selector && (modal || current === page)
      ? Array.from(scope.querySelectorAll(selector)).find(el=>el instanceof HTMLElement && el.getClientRects().length)
      : null;
    if (marked !== target) {
      clearMark();
      if (target instanceof HTMLElement) {
        marked = target;
        marked.classList.add("nerpa-target");
      }
    }
    const last = step === tips.length-1;
    render(html`
      <div class="nerpa-top">
        ${keyed(pose,html`<span class="nerpa-pose" data-pose=${pose}>
          <img alt="" src=${pose==="wave" ? "/nerpa.webp" : "/nerpa-poses.webp"}>
        </span>`)}
        <div>
          <div class="nerpa-name">Nerpa <span>·</span> ${step+1} of ${tips.length}</div>
          ${modal ? html`<strong>${topic.name}</strong>` :
            html`<select aria-label="Guide topic" @change=${(/** @type {Event} */ event)=>
              choose(/** @type {HTMLSelectElement} */(event.target).value,0)}>
              ${keys.map(key=>html`<option value=${key} .selected=${current===key}>${topics[key].name}</option>`)}
            </select>`}
        </div>
        <button type="button" class="nerpa-close" aria-label="Close guide" @click=${toggle}>×</button>
      </div>
      <div class="nerpa-copy" aria-live="polite" aria-atomic="true">
        <h3>${title}</h3>
        <p>${description}</p>
      </div>
      <div class="nerpa-actions">
        <button type="button" ?hidden=${!step} @click=${()=>choose(current,step-1)}>Back</button>
        ${marked ? html`<button type="button" class="nerpa-locate" @click=${locate}>Show me</button>` :
          current!==page && !modal ? html`<button type="button" @click=${()=>choose(page,0)}>This page</button>` : ""}
        <button type="button" class="primary" @click=${()=>last ? toggle() : choose(current,step+1)}>
          ${last ? "Done" : "Next tip"}</button>
      </div>`,panel);
  }
  signal.addEventListener("abort",()=>{
    cancelAnimationFrame(frame);
    dialogs.disconnect();
    area.disconnect();
    clearMark();
    slot.classList.remove("guiding");
    launcher.remove();
    panel.remove();
  },{once:true});
  watch();
  sync();
}
