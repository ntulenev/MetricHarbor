import test from "node:test";
import assert from "node:assert/strict";
import {assessment,checkDisplayed,checkTotal,intersections,reference} from "../../build/reference-values.mjs";

test("exact KPI and full month display reject near matches and wrong units",()=>{
  checkTotal("210\n events",210);
  for(const wrong of ["1,210 events","210 units","210.1 events"])assert.throws(()=>checkTotal(wrong,210));
  const rows=reference(2,1,1);
  assert.throws(()=>checkDisplayed(rows,2,1,1));
  assert.equal(reference(2,0,1,1)[0][1],reference(2,0,2)[0][1]);
  const months=rows.map(([day,n])=>{
    const d=new Date(day);
    d.setUTCMonth(d.getUTCMonth()+1,0);
    return [day+" – "+d.toISOString().slice(0,10),n];
  });
  checkDisplayed(months,2,1,1);
  months[25][0]="2028-02-01 – 2028-02-28";
  assert.throws(()=>checkDisplayed(months,2,1,1));
});

test("activity must overlap simultaneously and can be attributed to the same project",()=>{
  const span=(start,end,project=1)=>({start,end,project});
  const read=[span(0,10)],imports=[span(1,5)];
  for(const backup of [span(6,7),span(5,9)])assert.equal(intersections(read,imports,[backup]).both,0);
  const different=intersections(read,imports,[span(4,8,2)]);
  assert.equal(different.both,1);
  assert.equal(different.sameProjectBoth,0);
  assert.equal(intersections(read,imports,[span(4,8)]).sameProjectBoth,1);
  assert.equal(assessment("both",2000,1100,1200,0,different,90).outcome,"inconclusive");
  for(const args of [[2100,1800,0],[1100,2500,0],[1100,1500,1]])
    assert.equal(assessment("idle",2000,...args,{},90).outcome,"fail");
  assert.equal(assessment("imports",2000,1800,2000,0,{imports:20},90).outcome,"pass");
});

test("the shared project gate needs a full wave of reads during a local import and capture",()=>{
  const interval=project=>({start:0,end:10,project});
  const reads=Array.from({length:90},()=>interval(0));
  const result=(project,intervals=reads)=>{
    const coverage=intersections(intervals,[interval(0)],[interval(project)]);
    return assessment("sameProjectBoth",2000,1100,1500,0,coverage,reads.length).outcome;
  };
  assert.equal(result(1),"inconclusive");
  assert.equal(result(0,reads.slice(0,9)),"inconclusive");
  assert.equal(result(0,reads.slice(0,10)),"pass");
  assert.equal(result(0),"pass");
});
