import { html, render } from "lit-html";
export { html, render };
export { until } from "lit-html/directives/until.js";
import {
  createIcons,
  LayoutDashboard,
  ListChecks,
  FileText,
  ChartNoAxesCombined,
  Database,
  Users,
  History,
  Settings,
  SunMoon,
  LogOut,
  Plug,
  FolderOpen,
  Plus,
  ChevronRight,
  Menu,
} from "lucide";
export function icons() {
  createIcons({
    icons: {
      LayoutDashboard,
      ListChecks,
      FileText,
      ChartNoAxesCombined,
      Database,
      Users,
      History,
      Settings,
      SunMoon,
      LogOut,
      Plug,
      FolderOpen,
      Plus,
      ChevronRight,
      Menu,
    },
  });
}
/** @typedef {Record<string,any>} Item */
/** @typedef {(path:string,method?:string,body?:unknown,revision?:number,signal?:AbortSignal)=>Promise<any>} Api */
/** @typedef {{api:Api, project:Item, me:Item, page:string, id:string, sub:string, boardName?:string, namedPage?:boolean, replace?:(url:string)=>void, signal:AbortSignal, go:(path:string)=>void, refresh:()=>void, navigate?:()=>void, pin?:Item, explore?:(widget:Item,metric:Item,point:Item,range:Item)=>(()=>void)|null, openRecords?:(id:string,period:Item)=>void, guard:(check:()=>boolean)=>void, show:(body:any)=>void, run:(fn:()=>Promise<void>)=>void, error:(e:any)=>void}} Context */
/** @param {string} name */
export const icon = (name) => html`<i data-lucide=${name}></i>`;
/** @param {string} title @param {any} [actions] */
export const heading = (title, actions) =>
  html`<div class="row heading">
    <h1>${title}</h1>
    ${actions}
  </div>`;
/** @param {string} label @param {string} name @param {string|number} [value] @param {string} [type] @param {boolean} [required] */
export const field = (
  label,
  name,
  value = "",
  type = "text",
  required = true,
) =>
  html`<label
    >${label}<input
      aria-label=${label}
      name=${name}
      type=${type}
      .value=${String(value)}
      ?required=${required}
      step="any"
  /></label>`;
/** @param {string} label @param {string} name @param {Array<string|string[]>} choices @param {string} [current] @param {boolean} [disabled] */
export const select = (label, name, choices, current, disabled=false) =>
  html`<label
    >${label}<select aria-label=${label} name=${name} ?disabled=${disabled}>
      ${choices.map((c) => {
        const [key, title] = Array.isArray(c) ? c : [c, c];
        return html`<option value=${key} ?selected=${key === current}>
          ${title}
        </option>`;
      })}
    </select></label
  >`;
/** @param {string[]} heads @param {any[][]} rows */
export const table = (heads, rows) =>
  html`<div class="overflow">
    <table>
      <thead>
        <tr>
          ${heads.map((h) => html`<th scope="col">${h}</th>`)}
        </tr>
      </thead>
      <tbody>
        ${rows.map(
          (row) =>
            html`<tr>
              ${row.map((cell, i) => html`<td data-label=${heads[i]}>${cell}</td>`)}
            </tr>`,
        )}
      </tbody>
    </table>
    ${rows.length ? "" : html`<p class="empty">No records to show.</p>`}
  </div>`;
/** @param {Context} ctx @param {(data:Record<string,string>,form:HTMLFormElement)=>Promise<void>} fn */
export const submit = (ctx, fn) => (/** @type {SubmitEvent} */ e) => {
  e.preventDefault();
  const f = /** @type {HTMLFormElement} */ (e.currentTarget);
  ctx.run(() =>
    fn(
      /** @type {Record<string,string>} */ (
        Object.fromEntries(new FormData(f,e.submitter))
      ),
      f,
    ),
  );
};
/** @param {string} timeZone */
const clock=timeZone=>new Intl.DateTimeFormat(undefined,{
  timeZone,timeZoneName:"short",year:"numeric",month:"numeric",day:"numeric",
  hour:"numeric",minute:"numeric",second:"numeric"
});
/** @type {Intl.DateTimeFormat|undefined} */
let projectClock;
/** @param {string} iso */
export function date(iso){
  if(!iso)return "—";
  const instant=new Date(iso);
  return Number.isNaN(instant.getTime())?instant.toString():(projectClock??=clock("UTC")).format(instant);
}
/** @param {string} [value] */
export function projectZone(value="UTC"){
  try {projectClock=clock(value);}
  catch {projectClock=clock("UTC");}
}
/** @param {Api} api @param {string} path @returns {Promise<Item[]>} */
export async function all(api, path) {
  const items = [];
  for (;;) {
    const page = await api(
      path +
        (path.includes("?") ? "&" : "?") +
        "limit=200&cursor=" +
        items.length,
    );
    items.push(...page);
    if (page.length < 200) return items;
  }
}
