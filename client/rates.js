/** @import {Item} from "./ui.js" */

/** @param {Item} rate */
function unavailable(rate){
  if(rate.denominator==null)return "No complete pairs";
  return Number(rate.denominator)===0?"Zero denominator":"";
}

/** Explain gaps and exclusions without repeating valid inputs beside every trend bar.
 * @param {Item|undefined} rate */
export function rateWarning(rate){
  if(!rate)return "";
  const count=rate.excluded;
  const excluded=count?count+" incomplete "+(count===1?"pair":"pairs")+" excluded":"";
  return [unavailable(rate),excluded].filter(Boolean).join(" · ");
}

/** @param {Item} rate */
export function rateLabel(rate){
  const pair=rate.denominator==null?"":rate.numerator+" / "+rate.denominator;
  return [pair,unavailable(rate),rate.excluded+" excluded"].filter(Boolean).join(" · ");
}
