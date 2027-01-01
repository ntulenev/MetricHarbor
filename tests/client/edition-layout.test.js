import assert from "node:assert/strict";
import {test} from "node:test";
import {reviewReadings} from "../../client/edition-layout.js";
import {fixedDates} from "../../client/edition-compare.js";

function entry(widget,x,sectionIndex,sectionName,tab){
  return {widget,layout:{x,y:0},title:tab?"Volume":"Delivered",
    presentation:{sectionIndex,sectionName,tab,panel:tab?{title:"Routes"}:undefined},
    data:{from:"2028-01-01",to:"2028-02-01"}};
}

test("review order follows the grid with tab order at the first occupied position",()=>{
  const rows=[entry("west",0,1,"West"),entry("first",8,0,"Central","East"),
    entry("central",4,0,"Central"),entry("second",0,0,"Central","South")];
  const reviewed=reviewReadings(rows);
  assert.deepEqual(reviewed.map(r=>r.widget),["first","second","central","west"]);
  const labels=["Central · Routes · East · Volume","Central · Routes · South · Volume",
    "Central · Delivered","West · Delivered"];
  assert.deepEqual(reviewed.map(r=>r.reviewTitle),labels);
  assert.deepEqual(fixedDates({selection:{from:"2028-04-01"},readings:rows},
    {selection:{from:"2028-03-01"},readings:rows}),labels);
  assert.equal(rows[0].widget,"west");
  assert.ok(rows.every(row=>!row.reviewTitle));
});

test("matching section names fall back to filters and position, preserving older captures",()=>{
  const rows=["East","West","West"].map((area,i)=>({...entry(String(i),i,0,"Dispatch"),data:{filters:{area}}}));
  const titles=reviewReadings(rows).map(row=>row.reviewTitle);
  assert.match(titles[0],/area = East/);
  assert.match(titles[1],/area = West/);
  assert.equal(new Set(titles).size,3);
  const legacy=rows.map(({widget,title,data})=>({widget,title,data}));
  assert.deepEqual(reviewReadings(legacy).map(row=>row.widget),["0","1","2"]);
  assert.equal(reviewReadings([rows[0]])[0].reviewTitle,undefined);
});
