/** Round up to a legible interval without introducing fractional count ticks.
 * @param {number} span @param {number} intervals @param {boolean} whole */
export function tickStep(span,intervals,whole){
  const target=Math.max(whole?1:0,span/intervals);
  const base=10**Math.floor(Math.log10(target));
  const steps=whole&&base===1?[1,2,3,5]:[1,2,2.5,5];
  return base*(steps.find(n=>base*n>=target)??10);
}

/** Choose a zero-based domain with evenly spaced ticks and room for both signs.
 * @param {(number|null)[]} amounts @param {number} height @param {boolean} whole */
export function scale(amounts,height,whole=false){
  let low=0,high=0;
  for(const amount of amounts){
    if(amount==null)continue;
    low=Math.min(low,amount);
    high=Math.max(high,amount);
  }
  if(low===high)high=1;
  const intervals=Math.max(2,Math.min(6,Math.floor(height/31)));
  const step=tickStep(high-low,intervals,whole);
  const first=Math.floor(low/step),last=Math.ceil(high/step);
  const ticks=Array.from({length:last-first+1},(_,i)=>Number(((first+i)*step).toPrecision(12)));
  const min=ticks[0],max=ticks[ticks.length-1];
  /** @param {number} value */
  const position=value=>height*(max-value)/(max-min);
  return {ticks,position};
}

/** @param {number} width @param {number} count @param {number} spacing */
export function labelIndices(width,count,spacing){
  const n=Math.min(count,Math.floor(width/spacing)+1);
  if(count===0)return [];
  if(n<2)return [Math.floor(count/2)];
  return Array.from({length:n},(_,i)=>Math.round(i*(count-1)/(n-1)));
}
