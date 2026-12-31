import {test} from "node:test";
import assert from "node:assert/strict";
import {joinRows,plotRows,nines,percentLabel,columnSum,compatiblePanel,shareOf} from "../../client/report-data.js";
import {recordParts,calendarRows,readingCalendar,format} from "../../client/series.js";

test("configured record columns preserve the complete published label and absent values",()=>{
  assert.deepEqual(recordParts("Item · Open · Notes · Extra",3),["Item","Open","Notes · Extra"]);
  assert.deepEqual(recordParts(null,2),["(Missing)",""]);
  assert.deepEqual(recordParts("Item",3),["Item","",""]);
});

const points=[{group:"A",date:"2028-01-01",value:2},{group:"B",date:"2028-01-01",value:3},
  {group:"A",date:"2028-03-01",value:1},{group:"C",date:"2028-04-01",value:0}];
test("shares use complete buckets and never convert missing data to zero",()=>{
  const {rows,names}=plotRows(points,"shareBar","sum","items");
  assert.deepEqual(names,["A","B","C"]);
  assert.equal(rows[0].cells[0].share,40);
  assert.deepEqual(rows[2].cells.slice(0,2),[null,null]);
  assert.equal(rows[2].cells[2].value,0);
  assert.equal(rows[2].cells[2].share,null);
  assert.equal(rows[2].zeroTotal,true);
  assert.ok(plotRows(points,"shareBar","percentOfTotal","%").invalid);
});
test("independent rates cannot be presented as shares even when they sum to 100",()=>{
  const points=[{group:"A",date:"2028-01-01",value:60,rate:{numerator:3,denominator:5}},
    {group:"B",date:"2028-01-01",value:40,rate:{numerator:40,denominator:100}}];
  const independent=plotRows(points,"shareBar","ratioOfSums","%");
  assert.equal(independent.invalid,true);
  assert.deepEqual(independent.rows,[]);
  const common=plotRows(points.map(({rate,...point})=>point),"shareBar","percentOfTotal","%");
  assert.equal(common.invalid,false);
  assert.deepEqual(common.rows[0].cells.map(p=>p.share),[60,40]);
});

test("quarter boundaries, keyed comparisons and availability labels",()=>{
  const {rows}=plotRows(points,"quarterBar","sum","items");
  assert.deepEqual(rows.map(r=>r.label),["2028 Q1","2028 Q2"]);
  assert.equal(rows[0].cells[0].value,3);
  assert.equal(joinRows([{points:[points[1]]},{points:[points[0]]}])[0].cells[0],null);
  const trend=joinRows([{points:[{date:"2028-04-01",value:12}]},{points:[{date:"2028-01-01",value:2}]}]);
  assert.deepEqual(trend.map(r=>r.label),["2028-01-01","2028-04-01"]);
  assert.equal(trend[0].cells[0],null);
  assert.equal(nines(100),6);
  assert.notEqual(percentLabel(99.999999),percentLabel(100));
});

test("older reports cannot add rates or combine unlike keys",()=>{
  const matrix={mode:"matrix",totals:true};
  const members=[{groupBy:"region"},{groupBy:"region"}];
  assert.equal(compatiblePanel(matrix,members,[{aggregation:"avg"}]).totals,false);
  assert.throws(()=>compatiblePanel({mode:"stack"},members,[{aggregation:"ratioOfSums"}]));
  assert.throws(()=>compatiblePanel(matrix,[...members,{groupBy:"month"}],[]));
  assert.equal(columnSum([{value:null}]),null);
  assert.equal(columnSum([{value:0.1},{value:0.2}]),"0.3");
  assert.throws(()=>joinRows([{points:[points[0],points[0]]}]));
});

test("monthly report bars distinguish missing periods from measured zero",()=>{
  const range={interval:"month",from:"2027-12-01",to:"2028-07-01"};
  const model=plotRows(points,"labelBar","sum","items",range);
  assert.deepEqual(model.rows.map(r=>r.cells.find(Boolean)?.value??null),[null,2,null,1,0,null,null]);
  const quarters=plotRows(points,"quarterBar","sum","items",range);
  assert.deepEqual(quarters.rows.map(r=>r.label),["2027 Q4","2028 Q1","2028 Q2"]);
  assert.equal(quarters.rows[1].cells[0].value,3);
  assert.equal(plotRows(points,"labelBar","sum","items",{...range,interval:"total"}).rows.length,3);
});

test("group labels preserve missing, empty, quoted and unit-named categories independently",()=>{
  const data=[{date:"2028-01-01",group:null,value:12},{date:"2028-01-01",group:"orders",value:8}];
  const chart=plotRows(data,"shareBar","sum","orders");
  assert.deepEqual(chart.names,["(Missing)","orders"]);
  assert.deepEqual(chart.rows[0].cells.map(p=>p.share),[60,40]);
  const groups=[null,"","(Missing)","(Empty)","orders"];
  const mixed=plotRows(groups.map(group=>({...data[0],group})),"shareBar","sum","orders");
  assert.deepEqual(mixed.names,['"(Empty)"','"(Missing)"',"(Empty)","(Missing)","orders"]);
  assert.deepEqual(plotRows([data[0]],"labelBar","sum","orders").names,["orders"]);
  assert.deepEqual(plotRows([data[0]],"shareBar","sum","orders").names,["(Missing)"]);
});

test("zero totals are recorded, missing measures and empty days stay absent",()=>{
  const data=[{date:"2028-02-28",group:"North",value:0},{date:"2028-03-01",group:"North",value:null}];
  const range={from:"2028-02-28",to:"2028-03-02",interval:"day"};
  const model=plotRows(data,"shareBar","sum","orders",range);
  assert.deepEqual(model.names,["North"]);
  assert.equal(model.rows[0].zeroTotal,true);
  assert.equal(model.rows[0].cells[0].exactShare,null);
  assert.equal(model.rows[0].cells[0].value,0);
  assert.equal(model.rows[1].zeroTotal,false);
  assert.equal(model.rows[2].zeroTotal,false);
  assert.equal(model.rows[1].emptyMeasure,false);
  assert.equal(model.rows[2].emptyMeasure,true);
  assert.deepEqual(model.rows.map(r=>r.cells[0]?.value??null),[0,null,null]);
  assert.equal(shareOf({value:0},"0"),null);
  assert.equal(columnSum(data),"0");
  assert.equal(columnSum([]),null);
});

test("calendar plots and paged readings share missing dates and calendar exclusions",()=>{
  const points=[{date:"2028-02-28",group:"a",value:2},{date:"2028-03-01",group:"a",value:0}];
  const range={from:"2028-02-20",to:"2028-03-04",interval:"day",points};
  const widget={type:"shareBar",groupBy:"store",analysis:{weekdays:[1,2,3,4,5],holidays:["2028-03-02"]}};
  const expected=readingCalendar(range,widget.analysis);
  assert.equal(expected.length,9);
  assert.equal(expected.includes("2028-03-02"),false);
  assert.ok(expected.includes("2028-02-29"));
  for(const type of ["shareBar","labelBar","availability"]){
    assert.equal(plotRows(points,type,"sum","orders",range).rows.length,13);
    const rows=plotRows(points,type,"sum","orders",range,widget).rows;
    assert.deepEqual(rows.map(r=>r.label),expected);
  }
  const totals={...range,points:points.map(p=>({...p,group:null}))};
  assert.equal(joinRows([totals,totals]).length,13);
  const pages=calendarRows(range,widget);
  assert.equal(pages.length,expected.length);
  assert.deepEqual(pages.slice(5,8),[points[0],{date:"2028-02-29",gap:true,name:"a",value:null},points[1]]);
  const week={...range,interval:"week",from:"2028-02-28",to:"2028-03-13"};
  assert.deepEqual(readingCalendar(week,{weekdays:[1],holidays:["2028-02-28"]}),["2028-03-06"]);
});

test("quarter, ring and share values retain decimal precision through display rounding",()=>{
  const points=[{date:"2028-01-01",value:0.1},{date:"2028-02-01",value:0.2}];
  const {rows}=plotRows(points,"quarterBar","sum","items");
  assert.equal(rows[0].cells[0].value,0.3);
  assert.equal(rows[0].cells[0].exactValue,"0.3");
  const large=[{...points[0],value:1e16,exactValue:"9999999999999999.99"},{...points[1],value:0.02}];
  const total=columnSum(large);
  assert.equal(total,"10000000000000000.01");
  const quarter=plotRows(large,"quarterBar","sum","items").rows[0].cells[0];
  assert.equal(quarter.exactValue,total);
  for(let precision=0;precision<=6;precision++)assert.equal(format(quarter.exactValue,precision),format(total,precision));
  assert.equal(percentLabel(shareOf(large[0],total)),">99.9999%");
  assert.equal(percentLabel(shareOf(large[1],total)),"<0.0001%");
});
