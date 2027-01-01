/** @param {Record<string,string>} values */
export function reportingRule(values){
  if(values.period==="off")return {period:"off",graceHours:0,minimumRows:1,groupField:null,groups:[]};
  const groups=values.groups.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if(!!values.groupField!==!!groups.length)throw Error("Choose a text field and enter at least one group.");
  if(groups.length>100||groups.some(group=>group.length>160))
    throw Error("Enter at most 100 groups of up to 160 characters each.");
  if(new Set(groups).size!==groups.length)throw Error("Enter each required group only once.");
  return {period:values.period,...(Number(values.weekdays)?{graceBusinessDays:Number(values.weekdays)}:{}),
    graceHours:Number(values.grace),minimumRows:Number(values.minimum),
    groupField:values.groupField||null,groups};
}
