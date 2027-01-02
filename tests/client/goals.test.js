import {test} from "node:test";
import assert from "node:assert/strict";
import {pointGoal,goalSummary} from "../../client/goals.js";
import {rateLabel,rateWarning} from "../../client/rates.js";
import {metricRows} from "../../client/metric-export.js";
import {scale} from "../../client/timeline-scale.js";

test("goal gaps preserve decimal digits, inclusive bounds and absence",()=>{
  const maximum={direction:"atMost",target:"4.00"};
  assert.deepEqual(pointGoal(maximum,null,"h"),["≤ 4.00 h","",""]);
  assert.deepEqual(pointGoal(maximum,"4.000","h"),["≤ 4.00 h","Met","0"]);
  assert.deepEqual(pointGoal(maximum,"4.000000000001","h"),["≤ 4.00 h","Missed","+0.000000000001"]);
  const minimum={direction:"atLeast",target:"9007199254740993"};
  assert.equal(pointGoal(minimum,"9007199254740992","runs")[2],"-1");
  assert.equal(goalSummary({goal:maximum,unit:"h",goalMet:null}),"Target ≤ 4.00 h");
  assert.equal(goalSummary({goal:maximum,unit:"h",goalMet:false}),"Target ≤ 4.00 h · Missed");
});

test("partial totals retain their amount without a target decision or a numeric gap",()=>{
  for(const direction of ["atMost","atLeast"]){
    const goal={direction,target:"10"};
    const data={points:[{value:8,exactValue:"8",missingSummand:true}],goal,unit:"items",goalMet:true};
    assert.match(goalSummary(data),/Undetermined/);
    const [header,row]=metricRows("Example","Daily",1,{title:"Items",metricVersion:1},{name:"Count"},data);
    assert.equal(row[header.indexOf("Target status")],"Undetermined");
    assert.equal(row[header.indexOf("Actual − target")],"");
    assert.equal(row[header.indexOf("Partial sum")],"Yes");
    assert.equal(row[header.indexOf("Exact value")],"8");
  }
});

test("signed targets outside the observed domain stay on the plot",()=>{
  for(const goal of [-150,0,120]){
    const axis=scale([-3,2,7,goal],180);
    assert.ok(axis.position(goal)>=0&&axis.position(goal)<=180);
  }
});

test("portfolio rate warnings distinguish exclusions, unavailable readings and measured zero",()=>{
  assert.equal(rateWarning(undefined),"");
  assert.equal(rateWarning({numerator:"0",denominator:"8",excluded:0}),"");
  assert.equal(rateWarning({numerator:"0",denominator:"8",excluded:1}),"1 incomplete pair excluded");
  assert.equal(rateWarning({numerator:null,denominator:null,excluded:2}),"No complete pairs · 2 incomplete pairs excluded");
  assert.equal(rateWarning({numerator:"5",denominator:"0.00",excluded:0}),"Zero denominator");
  assert.equal(rateWarning({numerator:"1",denominator:"0",excluded:1}),"Zero denominator · 1 incomplete pair excluded");
});

test("rate labels distinguish empty pairs and zero denominators",()=>{
  assert.equal(rateLabel({numerator:null,denominator:null,excluded:2}),"No complete pairs · 2 excluded");
  assert.equal(rateLabel({numerator:"1",denominator:"0",excluded:1}),"1 / 0 · Zero denominator · 1 excluded");
  assert.equal(rateLabel({numerator:"0",denominator:"8",excluded:0}),"0 / 8 · 0 excluded");
});
