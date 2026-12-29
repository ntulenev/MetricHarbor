/** @import {Item} from "./ui.js" */

/** @param {Item} goal @param {string} unit */
export function targetLabel(goal,unit){
  return "Target "+(goal.direction==="atMost"?"≤":"≥")+" "+goal.target+" "+unit;
}

/** @param {boolean|null|undefined} met */
export function verdict(met){
  return met==null?"":met?"Met":"Missed";
}

/** @param {Item} data */
export function goalSummary(data){
  return data.goal ? [targetLabel(data.goal,data.unit),verdict(data.goalMet)].filter(Boolean).join(" · ") : "";
}
