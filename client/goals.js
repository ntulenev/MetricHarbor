/** @import {Item} from "./ui.js" */
import {Decimal} from "decimal.js";

/** A reading and target can each have 28 decimal digits on opposite sides of the point. */
const Exact=Decimal.clone({precision:60});

/** @param {Item} goal @param {string|null|undefined} value @param {string} unit @param {boolean} [partial] */
export function pointGoal(goal,value,unit,partial=false){
  const limit=(goal.direction==="atMost"?"≤":"≥")+" "+goal.target+" "+unit;
  if(partial)return [limit,"Undetermined",""];
  if(value==null)return [limit,"",""];
  const gap=new Exact(value).minus(goal.target);
  const met=goal.direction==="atMost"?gap.lte(0):gap.gte(0);
  return [limit,verdict(met),(gap.gt(0)?"+":"")+gap.toFixed()];
}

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
  return data.goal ? [targetLabel(data.goal,data.unit),data.points?.some(/** @param {Item} p */ p=>p.missingSummand)?"Undetermined":verdict(data.goalMet)].filter(Boolean).join(" · ") : "";
}
