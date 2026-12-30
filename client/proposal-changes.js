/** @import {Item} from "./ui.js" */

/** @param {Item} original @param {Item} current */
export function sourceChanges(original,current){
  const changes=[];
  if(current.latest!==original.latest)changes.push(`Latest metric v${original.latest} → v${current.latest}`);
  if(current.revision!==original.revision)changes.push(`Dataset revision ${original.revision} → ${current.revision}`);
  if(current.imported!==original.imported)changes.push("New delivery");
  if(current.changed!==original.changed)changes.push("Observations changed");
  return changes;
}
