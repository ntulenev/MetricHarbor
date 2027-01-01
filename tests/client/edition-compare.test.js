import assert from "node:assert/strict";
import {test} from "node:test";
import {aligned,compatible,eligible,matchingReadings,suggestion,fixedDates,evidence} from "../../client/edition-compare.js";

test("calendar gaps and empty measurements never imply a numeric gain or loss",()=>{
  const data=(from,points)=>({from,to:from.slice(0,8)+"06",interval:"day",points});
  const a=data("2028-02-01",[
    {date:"2028-02-01",gap:true},{date:"2028-02-02",exactValue:null},
    {date:"2028-02-03",exactValue:"0"},{date:"2028-02-04",gap:true},
    {date:"2028-02-05",group:"North",exactValue:null,rate:{denominator:"0"}}]);
  const b=data("2028-03-01",[
    {date:"2028-03-01",exactValue:null},{date:"2028-03-02",gap:true},
    {date:"2028-03-03",exactValue:"10"},{date:"2028-03-04",group:"South",exactValue:"0"},
    {date:"2028-03-05",gap:true}]);
  const rows=aligned(a,b);
  assert.deepEqual(rows.map(row=>row.state),["Unchanged","Unchanged","Changed","Added","Unchanged"]);
  assert.deepEqual(rows.map(row=>row.difference),[null,null,"10",null,null]);
  assert.deepEqual(aligned(b,a).map(row=>row.state),["Unchanged","Unchanged","Changed","Missing","Unchanged"]);
});

test("correction previews require a verified definition even before approval",()=>{
  const row={widget:"a",metric:"orders",calculation:{aggregation:"sum"},data:{interval:"day"}};
  const draft={status:"draft",readings:[row]};
  const published={status:"published",readings:[row]};
  assert.ok(matchingReadings(draft,published));
  for(const calculation of [null,{}, {aggregation:null},{aggregation:"last"}]){
    const legacy={...published,readings:[{...row,calculation}]};
    assert.equal(matchingReadings(draft,legacy),false);
    assert.equal(matchingReadings(legacy,draft),false);
  }
});

test("only one complete adjacent edition can be suggested, even across a leap month",()=>{
  const common={dashboard:"a",page:"b",publication:1,status:"published"};
  const current={...common,id:"current",selection:{from:"2028-03-01",to:"2028-04-01"}};
  const prior={...common,id:"first",from:"2028-02-01",to:"2028-03-01",selection:{}};
  const corrected={...prior,id:"revision",previous:"first"};
  assert.equal(suggestion(current,[corrected]).item,corrected);
  assert.match(suggestion(current,[prior,corrected]).message,/Multiple/);
  assert.match(suggestion(current,[{...prior,incomplete:true}]).message,/incomplete/);
  assert.match(suggestion(current,[{...prior,publication:2}]).message,/publication or filters/);
  assert.equal(suggestion(current,[{...prior,status:"draft"}]).item,undefined);
  assert.match(suggestion(current,[]).message,/2028-02-01/);
  assert.match(suggestion({...current,selection:{from:"2028-01-03",to:"2028-01-10"}},[]).message,/2027-12-27/);
  const fixed={widget:"a",title:"Fixed",data:{from:"2027-01-01",to:"2028-01-01"}};
  const selected={...current,readings:[fixed]};
  assert.equal(suggestion(selected,[prior]).item,undefined);
  assert.deepEqual(fixedDates(selected,{...prior,readings:[fixed]}),["Fixed"]);
});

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
  assert.deepEqual(diff.map(row=>row.state),["Changed","Added","Unchanged","Unpaired"]);
  assert.equal(diff[0].difference,"-0.00000000000000001");
  assert.equal(diff[1].difference,null);
  assert.equal(diff[2].earlier,"2028-02-29");
  assert.equal(diff[3].earlier,undefined);
});

test("KPI summaries use exact differences, stable targets and percentage points",()=>{
  const metric=(value,unit="days",direction="atMost",target="10")=>({presentation:{type:"kpi"},
    data:{unit,points:[point(null,value)],interval:"total",goal:{direction,target},from:"2028-01-01"}});
  const gained=evidence(metric("12"),metric("10"));
  assert.equal(gained.kpi.delta,"-2 days");
  assert.equal(gained.kpi.relative,"-16.67");
  assert.equal(gained.kpi.crossing,"Target reached");
  assert.equal(evidence(metric("0"),metric("11")).kpi.relative,null);
  assert.equal(evidence(metric("10"),metric("10.000000000000000000000000001")).kpi.crossing,"Target lost");
  assert.equal(evidence(metric("12"),metric("10","days","atMost","15")).kpi.crossing,"");
  const rate=evidence(metric("9","%","atLeast"),metric("10","%","atLeast")).kpi;
  assert.equal(rate.crossing,"Target reached");
  assert.equal(rate.delta,"+1 percentage point");
  assert.equal(rate.relative,null);
  assert.equal(evidence(metric("0"),metric(null)).kpi,null);
});

test("period coverage separates missing values, zeros and unpaired calendar positions",()=>{
  const month=(from,to,points)=>({data:{...series(from,"day",points),to}});
  const a=month("2028-02-01","2028-03-01",[point("2028-02-01","0"),point("2028-02-02","1")]);
  const b=month("2028-03-01","2028-04-01",[point("2028-03-01","0"),point("2028-03-03","0"),
    point("2028-03-30","20"),point("2028-03-31","30")]);
  const review=evidence(a,b);
  assert.deepEqual([...review.counts],[["Unchanged",{index:0,count:1}],["Missing",{index:1,count:1}],
    ["Added",{index:2,count:1}],["Unpaired",{index:3,count:2}]]);
  assert.equal(review.rows.length,5);
});

test("excluded days stay unpaired while a real data gap remains a change",()=>{
  const analysis={weekdays:[1,2,3,4,5],holidays:["2028-03-03"]};
  const item=(from,to,points)=>({data:{from,to,points,interval:"day"},calculation:{analysis}});
  const a=item("2028-02-01","2028-02-06",[point("2028-02-01","0"),
    {...point("2028-02-02",null),gap:true},point("2028-02-03","9"),point("2028-02-04","5")]);
  const b=item("2028-03-01","2028-03-06",[point("2028-03-01","0"),point("2028-03-02","20")]);
  const {rows}=evidence(a,b);
  assert.deepEqual(rows.map(r=>r.state),["Unchanged","Added","Unpaired","Unpaired"]);
  assert.ok(rows.slice(1).every(row=>row.difference===null));
  assert.deepEqual(evidence(b,a).rows.map(r=>r.state),["Unchanged","Missing","Unpaired","Unpaired"]);
});

test("weekly exclusions respect partial starts and included days within the same week",()=>{
  const item=(from,to,dates)=>({data:{from,to,interval:"week",points:dates.map(d=>point(d,"5"))},
    calculation:{analysis:{weekdays:[1,3],holidays:["2028-01-10"]}}});
  const partial=item("2028-01-06","2028-01-14",["2028-01-10"]);
  const full=item("2028-01-17","2028-01-27",["2028-01-17","2028-01-24"]);
  assert.deepEqual(evidence(partial,full).rows.map(row=>row.state),["Unpaired","Unchanged"]);
});

test("changes retain exact signed decimal differences across the full source scale",()=>{
  const large=series("2028-01-01","total",[point(null,"100000000000000000000")]);
  const small=series("2028-01-01","total",[point(null,"0.0000000000000000000000000001")]);
  const expected="99999999999999999999.9999999999999999999999999999";
  assert.equal(aligned(small,large)[0].difference,expected);
  assert.equal(aligned(large,small)[0].difference,"-"+expected);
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
  const days=(report,weekdays)=>({...report,readings:[{...row,calculation:{aggregation:"avg",analysis:{weekdays}}}]});
  assert.ok(compatible(days(a,[1,3]),days(b,[3,1])));
  assert.equal(compatible(days(a,[1]),days(b,[5])),false);
  assert.equal(compatible({...a,readings:[row,row]},{...b,readings:[row,row]}),false);
  for(const patch of [{id:"a"},{dashboard:"other"},{page:"new"},{publication:3},
    {status:"draft"},{status:"withdrawn"},{selection:{filters:{zone:"north"}}}])
    assert.equal(eligible(a,{...b,...patch}),false);
  for(const patch of [{widget:"other"},{metric:"temp"},{calculation:null},{calculation:{aggregation:"sum"}},
    {calculation:{aggregation:"avg",wholeMonths:true}},{calculation:{aggregation:"avg",comparePrevious:true}},
    {calculation:{aggregation:"avg",analysis:{mode:"cumulative"}}},
    {calculation:{aggregation:"avg",analysis:{weekdays:[1]}}},
    {calculation:{aggregation:"avg",analysis:{holidays:["2028-03-01"]}}},
    {data:{...data,unit:"hours"}},{data:{...data,version:1}},{data:{...data,timeZone:"Europe/Oslo"}},
    {data:{...data,interval:"week"}},{data:{...data,filters:{zone:"north"}}}])
    assert.equal(compatible(a,{...b,readings:[{...row,...patch}]}),false);
});
