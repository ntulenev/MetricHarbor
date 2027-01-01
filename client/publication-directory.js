import {all} from "./ui.js";
import {resolveName,routeNames} from "./routes.js";
/** @import {Api,Item} from "./ui.js" */

/** Resolve only the requested member publication. Identifier bookmarks already
 * specify the project, so the two authorized directory reads are independent.
 * @param {Api} api @param {ReturnType<typeof import("./routes.js").parseRoute>} route
 * @param {AbortSignal} signal */
export function publicationDirectory(api,route,signal){
  if(route?.page!=="overview"||!route.alias&&(!route.id||
    ["templates","proposals","report-updates","reports","setup"].includes(route.id)))return null;
  const {slug,pid,alias,id}=route;
  if(!slug&&!/^[0-9a-f-]{36}$/i.test(pid))return Promise.resolve(null);
  /** @param {string} path */
  const get=path=>api(path,"GET",undefined,undefined,signal);
  /** @type {Promise<Item|undefined>} */
  const project=slug?get("/projects?slug="+slug).then(items=>items.find((/** @type {Item} */ p)=>p.slug===slug)):
    get("/projects/"+pid).then(item=>item.id===pid?item:undefined);
  /** @param {string} key */
  const list=key=>all(get,"/projects/"+key+"/dashboards/names");
  const entries=slug?project.then(item=>item&&!signal.aborted?list(item.id):[]):list(pid);
  return Promise.all([project,entries]).then(([item,entries])=>{
    if(!item||signal.aborted)return null;
    const names=routeNames(entries,item.slug);
    const selected=alias?resolveName(names,alias):id;
    const boardName=names.get(selected);
    return boardName?{project:item,id:selected,boardName}:null;
  });
}
