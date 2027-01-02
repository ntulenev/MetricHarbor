/** @param {import("./ui.js").Item} source */
export function sourceGuidance(source){
  const modes=/** @type {Record<string,string>} */({
    rolling7:"7-day average",rolling30:"30-day average",rolling90:"90-day average",
    cumulative:"running total",previousWeek:"previous week",previousMonth:"previous month",previousYear:"previous year"
  });
  const notes=[];
  if(source.fixedPeriod)notes.push("This widget uses fixed dates.");
  if(source.wholeMonths)notes.push("Dates expand to whole months.");
  if(source.filtered)notes.push("A local filter narrows the data.");
  if(source.customCalendar)notes.push("The widget calendar may exclude dates.");
  if(source.analysis)notes.push("Time analysis · "+modes[source.analysis]+".");
  if(source.grouped)notes.push("Values are split by group.");
  if(source.year)notes.push("Select "+source.year+".");
  if(source.visibility==="collapsed")notes.push("Expand the section.");
  if(source.visibility==="records")notes.push("Show tables.");
  if(source.tab)notes.push("Select the “"+source.tab+"” tab.");
  return notes.join(" ");
}

/** @param {string} value */
export function validDate(value){
  return /^\d{4}-\d{2}-\d{2}$/.test(value)&&
    !value.startsWith("0000")&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
}

/** @param {string} from @param {string} until */
export function periodError(from,until){
  const day=86400000,maxDays=731;
  if(!validDate(from))return "Choose a valid start date.";
  if(!validDate(until))return "Choose a valid end date.";
  const days=(Date.parse(until)-Date.parse(from))/day;
  if(days<1)return "Choose an end date after the start date.";
  if(days>maxDays)return "This period spans "+days+" days. Shorten it to "+maxDays+" days or fewer.";
  return "";
}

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
    max:"Use the highest value.",last:"Use the last observed value.",median:"Use the middle of the ordered values.",
    prepared:"Read the single value supplied for this period. Multiple values cannot be combined."
  });
  return meanings[calculation]||(/^p\d+$/.test(calculation)?
    "Use percentile "+calculation.slice(1)+" of the ordered values.":"Use the published metric calculation.");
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
/** Keep the REST series sparse and fold runs of missing local dates into one row.
 * @param {string} from @param {string} until
 * @param {import("./ui.js").Item[]} points */
export function dailyRows(from,until,points){
  const oneDay=86400000;
  const byDate=new Map(points.map(p=>[p.date,p]));
  const end=Date.parse(until);
  /** @type {import("./ui.js").Item[]} */
  const rows=[];
  for(let at=Date.parse(from);at<end;at+=oneDay){
    const date=new Date(at).toISOString().slice(0,10);
    const point=byDate.get(date);
    if(point){rows.push(point);continue;}
    const last=rows.at(-1);
    if(last?.missingDays){
      last.through=date;
      last.missingDays++;
    }else rows.push({date,through:date,missingDays:1,value:null});
  }
  return rows;
}

/** @param {string} calculation */
export function definitionHint(calculation){
  switch(calculation){
    case "countIf":case "sumIf":return "Explain which rows count and which are excluded.";
    case "ratioOfSums":return "Name the numerator and denominator and explain which pairs count.";
    case "weightedAvg":return "Name the measure and explain how each observation is weighted.";
    default:return "Describe the population and the measure in business terms.";
  }
}
