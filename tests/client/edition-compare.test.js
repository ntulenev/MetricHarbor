import assert from "node:assert/strict";
import {test} from "node:test";
import {aligned,compatible,eligible} from "../../client/edition-compare.js";

const series=(from,interval,points)=>({from,interval,points});
const point=(date,exactValue,group=null)=>({date,exactValue,group});

test("period alignment preserves missing dates, groups and exact changes across leap February",()=>{
  const base=series("2028-02-01","day",[
    point("2028-02-01","-0.12345678901234567","west"),
    {...point("2028-02-02",null),gap:true},
    point("2028-02-29","0","west")]);
  const next=series("2028-03-01","day",[
    point("2028-03-01","-0.12345678901234568","west"),
    point("2028-03-02","0","east"),
    point("2028-03-29","0","west"),
    point("2028-03-31","12","west")]);
  const diff=aligned(base,next);
  assert.deepEqual(diff.map(row=>row.state),["Changed","Added","Unchanged","Added"]);
  assert.equal(diff[0].difference,"-0.00000000000000001");
  assert.equal(diff[1].difference,null);
  assert.equal(diff[2].earlier,"2028-02-29");
  assert.equal(diff[3].earlier,undefined);
});

test("calendar positions use Monday, partial months and totals without matching unrelated groups",()=>{
  for(const [interval,first,second] of [["week","2027-12-27","2028-01-03"],
    ["month","2027-12-01","2028-01-01"],["total",null,null]]){
    const rows=aligned(series("2027-12-30",interval,[point(first,"9"),point(first,"7","")]),
      series("2028-01-06",interval,[point(second,"11"),point(second,"7","All")]));
    assert.equal(rows[0].difference,"2");
    assert.deepEqual(rows.slice(1).map(row=>row.state),["Missing","Added"]);
  }
});

test("comparison requires two distinct published editions with matching definitions and filters",()=>{
  const data={version:2,unit:"days",timeZone:"UTC",interval:"day"};
  const row={widget:"cost",metric:"duration",calculation:{aggregation:"avg"},data};
  const a={id:"a",page:"p",dashboard:"d",publication:2,status:"published",readings:[row],
    selection:{from:"2028-02-01",anyOf:{zone:["east","west"]}}};
  const b={...a,id:"b",selection:{from:"2028-03-01",anyOf:{zone:["west","east"]}}};
  assert.ok(compatible(a,b));
  for(const patch of [{id:"a"},{dashboard:"other"},{page:"new"},{publication:3},
    {status:"draft"},{status:"withdrawn"},{selection:{filters:{zone:"north"}}}])
    assert.equal(eligible(a,{...b,...patch}),false);
  for(const patch of [{widget:"other"},{metric:"temp"},{calculation:null},{calculation:{aggregation:"sum"}},
    {data:{...data,unit:"hours"}},{data:{...data,version:1}},{data:{...data,timeZone:"Europe/Oslo"}},
    {data:{...data,interval:"week"}},{data:{...data,filters:{zone:"north"}}}])
    assert.equal(compatible(a,{...b,readings:[{...row,...patch}]}),false);
});
