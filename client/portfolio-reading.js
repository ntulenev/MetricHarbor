/** @param {string} calculation */
export function formula(calculation){
  const meanings=/** @type {Record<string,string>} */({
    sum:"Add the observed values.",countRows:"Count all observations.",
    countIf:"Count only rows that match the published condition.",
    sumIf:"Add values only for rows that match the published condition.",
    countDistinct:"Count each distinct nonmissing value once.",
    weightedAvg:"Divide the sum of each value times its weight by the sum of the weights.",
    ratioOfSums:"Divide the sum of paired numerators by the sum of paired denominators and multiply by 100.",
    avg:"Divide the total by the number of nonmissing values.",min:"Use the lowest value.",
    max:"Use the highest value.",last:"Use the last observed value.",median:"Use the middle of the ordered values."
  });
  return meanings[calculation]||(/^p\d+$/.test(calculation)?
    "Use percentile "+calculation.slice(1)+" of the ordered values.":"Use the published calculation.");
}

/** @param {string} difference */
export function mismatch(difference){
  return /** @type {Record<string,string>} */({
    measure:"Measured field",denominator:"Denominator",weights:"Weighting field",condition:"Row condition",
    dimensions:"Grouping fields",schema:"Source schema"
  })[difference];
}

/** @param {number|null} value @param {number} peak @param {boolean} signed */
export function bar(value,peak,signed){
  const baseline=signed?50:0;
  if(value==null)return {state:"gap",left:baseline,width:0};
  if(value===0)return {state:"zero",left:baseline,width:0};
  const width=Math.abs(value)/peak*(100-baseline);
  return {state:value<0?"negative":"positive",left:value<0?baseline-width:baseline,width};
}
