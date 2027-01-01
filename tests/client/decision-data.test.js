import test from "node:test";
import assert from "node:assert/strict";
import {canFollow,capturedRow,memberName,ownerFilters,pointText,queueQuery} from "../../client/decision-data.js";

test("a departed owner stays selected in filters without becoming eligible for assignment",()=>{
  const members=[{id:"current",name:"Reviewer"}];
  assert.deepEqual(ownerFilters(members,"old"),[["","All owners"],["current","Reviewer"],["old","Former member"]]);
  assert.deepEqual(ownerFilters(members,"current"),ownerFilters(members));
  assert.equal(members.length,1);
});

test("follow-up actions are limited to active project editors and administrators",()=>{
  for(const role of ["viewer","reader",undefined])assert.equal(canFollow({role},{}),false);
  for(const role of ["admin","editor"]){
    assert.equal(canFollow({role},{}),true);
    assert.equal(canFollow({role,archived:true},{}),false);
    assert.equal(canFollow({role},{demo:true}),false);
  }
  assert.equal(memberName([],"old"),"Former member");
  assert.equal(memberName([],null),"Unassigned");
  assert.equal(memberName([{id:"a",name:"Editor"}],"a"),"Editor");
});

test("a decision opens only the original row of a visible edition",()=>{
  const data={points:[{date:"2028-02-28",value:0},{date:"2028-02-29",gap:true}],unit:"orders"};
  const reading={widget:"one",data,grouped:false};
  const edition={id:"initial",status:"published",readings:[reading]};
  const source={edition:edition.id,widget:reading.widget,point:0};
  assert.equal(capturedRow(edition,source).point,data.points[0]);
  assert.equal(capturedRow({...edition,id:"correction",previous:edition.id},source),null);
  assert.equal(capturedRow({...edition,status:"withdrawn"},source),null);
  assert.equal(capturedRow(edition,{...source,widget:"two"}),null);
  for(const point of [-1,0.5,2,null])assert.equal(capturedRow(edition,{...source,point}),null);
  assert.equal(pointText(reading,data.points[0]),"2028-02-28 · All · 0 orders");
  assert.equal(pointText({...reading,data:{...data,from:"2028-02-01",to:"2028-03-01"}},{value:47}),
    "2028-02-01 to 2028-03-01 (exclusive) · All · 47 orders");
  assert.equal(pointText(reading,data.points[1]),"2028-02-29 · (Calendar gap) · No value");
  assert.match(pointText(reading,{value:10,exactValue:"10.00000000000000001"}),/10\.00000000000000001 orders/);
});

test("queue keeps the inclusive deadline and open filter across pages without empty parameters",()=>{
  const params=queueQuery({owner:"",closed:"false",edition:"report",through:"2028-02-29"},10);
  assert.equal(params,"/decisions?limit=10&cursor=10&closed=false&edition=report&through=2028-02-29");
  assert.equal(queueQuery({closed:"",owner:"current"},0),"/decisions?limit=10&cursor=0&owner=current");
});
