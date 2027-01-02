import test from "node:test";
import assert from "node:assert/strict";
import {bar,dailyRows,definitionHint,formula,mismatch,periodError,sourceGuidance} from "../../client/portfolio-reading.js";

test("portfolio source guidance explains restrictions before a reader leaves the comparison",()=>{
  assert.equal(sourceGuidance({}),"");
  const notes=sourceGuidance({customCalendar:true,analysis:"rolling7",tab:"Events",visibility:"collapsed"});
  assert.match(notes,/calendar may exclude dates/);
  assert.match(notes,/7-day average/);
  assert.match(notes,/Expand.*Events/);
  assert.match(sourceGuidance({analysis:"previousYear",year:2028,visibility:"records"}),/previous year.*2028.*tables/);
});

test("portfolio periods include leap days and explain disabled dates",()=>{
  assert.equal(periodError("2028-02-29","2028-03-01"),"");
  assert.equal(periodError("2028-01-01","2030-01-01"),"");
  assert.match(periodError("2028-01-01","2030-01-02"),/732.*731/);
  assert.match(periodError("2028-02-29","2028-02-29"),/after/);
  assert.match(periodError("2028-03-01","2028-02-29"),/after/);
  assert.match(periodError("2027-02-29","2028-03-01"),/start/);
  assert.match(periodError("","2028-02-29"),/start/);
  assert.match(periodError("2028-02-29",""),/end/);
});

test("negative and positive portfolio values sit on opposite sides of zero",()=>{
  assert.deepEqual(bar(-2,2,true),{state:"negative",left:0,width:50});
  assert.deepEqual(bar(2,2,true),{state:"positive",left:50,width:50});
  assert.equal(bar(null,0,false).state,"gap");
  assert.equal(bar(0,0,false).state,"zero");
  assert.equal(bar(2,2,false).width,100);
  assert.ok(bar(0.00001,2,true).width>0);
});

test("reader explanations separate conditions, weighting and paired ratios",()=>{
  assert.match(formula("ratioOfSums"),/paired denominators/);
  assert.match(formula("weightedAvg"),/weights/);
  assert.match(formula("sumIf"),/condition/);
  assert.equal(mismatch("denominator"),"Denominator");
});
test("daily rows preserve zero, null and signed values and condense missing calendar runs",()=>{
  const points=Object.freeze([{date:"2028-02-28",value:0},{date:"2028-03-02",value:null},
    {date:"2028-03-03",value:-2}]);
  const rows=dailyRows("2028-02-27","2028-03-05",points);
  assert.deepEqual(rows.map(p=>p.missingDays??p.value),[1,0,2,null,-2,1]);
  assert.equal(rows[2].date,"2028-02-29");
  assert.equal(rows[2].through,"2028-03-01");
  assert.equal(rows.at(-1).date,"2028-03-04");
  assert.equal(dailyRows("2027-01-01","2029-01-01",[])[0].missingDays,731);
  assert.match(definitionHint("ratioOfSums"),/numerator and denominator/);
  assert.match(definitionHint("weightedAvg"),/weighted/);
  assert.match(definitionHint("countIf"),/excluded/);
});
