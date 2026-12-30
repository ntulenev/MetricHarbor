/** @param {number} months @param {string} timeZone @param {Date} [now] */
export function monthWindow(months,timeZone,now=new Date()){
  const parts=new Intl.DateTimeFormat("en-US",{timeZone,year:"numeric",month:"numeric",day:"numeric"}).formatToParts(now);
  /** @param {string} key */
  const read=key=>Number(parts.find(p=>p.type===key)?.value);
  /** @param {number} offset @param {number} [day] */
  const date=(offset,day=1)=>new Date(Date.UTC(read("year"),read("month")-1+offset,day)).toISOString().slice(0,10);
  return {from:date(-months),to:months?date(0):date(0,read("day")+1)};
}

/** @param {string} exclusive */
export function inclusive(exclusive){
  const day=new Date(exclusive);
  day.setUTCDate(day.getUTCDate()-1);
  return day.toISOString().slice(0,10);
}
