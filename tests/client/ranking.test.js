import test from "node:test";
import assert from "node:assert/strict";
import {ranked} from "../../client/ranking.js";

test("exact ordering uses stable group ties, missing changes last and immutable source order",()=>{
  const points=[
    {group:"B",exactValue:"9007199254740992",previous:{change:"-2"}},
    {group:"New",exactValue:"9007199254740993"},
    {group:"A",exactValue:"9007199254740992",previous:{change:"-2"}},
    {group:"Empty",exactValue:null},
    {group:"C",exactValue:"0",previous:{change:"0"}}
  ];
  const order=sort=>ranked(points,sort).map(p=>p.group);
  assert.deepEqual(order("valueDesc"),["New","A","B","C","Empty"]);
  assert.deepEqual(order("changeAsc"),["A","B","C","Empty","New"]);
  assert.deepEqual(order("changeDesc"),["C","A","B","Empty","New"]);
  assert.deepEqual(order("valueAsc"),["C","A","B","New","Empty"]);
  assert.equal(points[0].group,"B");
});
