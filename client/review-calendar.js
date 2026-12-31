/** @param {Date} time @param {string} zone @param {string} cadence */
export function nextRuns(time,zone,cadence){
  const day=new Intl.DateTimeFormat("sv-SE",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit"}).format(time);
  const local=new Date(day+"T00:00:00Z");
  const weekly=cadence==="weekly";
  if(weekly)local.setUTCDate(local.getUTCDate()-(local.getUTCDay()+6)%7);
  else local.setUTCDate(1);
  return [1,2].map(()=>{
    if(weekly)local.setUTCDate(local.getUTCDate()+7);
    else local.setUTCMonth(local.getUTCMonth()+1);
    return local.toISOString().slice(0,10);
  });
}

/** Account for a replaced schedule only once in the annual projection.
 * @param {Record<string,number>} capacity @param {string} frequency
 * @param {{frequency:string,enabled:boolean}} [previous] */
export function projectedRuns(capacity,frequency,previous){
  const before=previous?.enabled?capacity[previous.frequency]:0;
  return capacity.annual-before+capacity[frequency];
}
