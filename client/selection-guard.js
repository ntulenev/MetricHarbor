/** @import {Item} from "./ui.js" */

/** A saved source can be private or shared. Verify non-default sources against the full list.
 * @param {Item|null} state */
export function defaultsOnly(state){
  const source=state?.selectionScope;
  return !source?.view||source.wasDefault===true;
}

/** Use one cache key for preload and the dashboard's account selection.
 * @param {string} dashboard @param {Item|null} state */
export function selectionPath(dashboard,state){
  return "/views?dashboard="+dashboard+(defaultsOnly(state)?"&defaultsOnly=true":"");
}

/** History is a hint, never permission to drop a filter or restore another user's view.
 * @param {Item} state @param {Item} context @param {Item[]|null} views */
export function selectionStatus(state,context,views){
  const {publication,page,account,dashboard}=context;
  if(state?.usePublished===publication)return "published";
  if(!views)return "unavailable";
  if(!state?.reloadPeriod)return "default";
  const previous=state.selectionScope;
  if(!previous)return state.detail?"detail":"review";
  if(previous.account!==account||previous.dashboard!==dashboard||previous.page!==page||
    previous.publication!==publication)return "review";
  if(previous.view&&!views.some(v=>v.id===previous.view&&v.revision===previous.revision&&
      v.publication===publication&&v.page===page))return "review";
  return "restore";
}

/** Reject the complete selection if any binding is missing or any choice was retired.
 * @param {Item} period @param {Map<string,Item>} fields */
export function validBindings(period,fields){
  return Object.entries(period).every(([key,value])=>{
    if(!key.startsWith("filter.")||!value?.length)return true;
    const field=fields.get(key.slice("filter.".length));
    return !!field&&(!field.enumerated||(Array.isArray(value)?value:[value]).every(v=>field.choices.has(v)));
  });
}
