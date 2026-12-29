/** @import {Item} from "./ui.js" */

/** @param {Item} rate */
export function rateLabel(rate){
  const pair=rate.denominator==null?"No complete pairs":
    rate.numerator+" / "+rate.denominator+(Number(rate.denominator)===0?" · Zero denominator":"");
  return pair+" · "+rate.excluded+" excluded";
}
