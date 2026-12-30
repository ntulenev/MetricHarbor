import {test} from "node:test";
import assert from "node:assert/strict";
import {coverage,scopeLabels,emptyReason} from "../../client/widget-scope.js";

test("coverage counts synchronized fields once and describes the actual period",()=>{
  const fields=new Map([["a",{label:"Region",ids:["a","b"]}]]);
  const selected={filters:["b"],wholeMonths:true};
  const fixed={from:"2028-02-01",to:"2028-03-01"};
  const period={from:"2028-02-15",to:"2028-03-01","filter.a":["West","East"]};
  assert.deepEqual(coverage([selected,fixed],fields),[{label:"Region",linked:1,total:2}]);
  assert.deepEqual(scopeLabels(selected,fields,period),["Full months · 2028-02","Region · West or East"]);
  assert.deepEqual(scopeLabels(fixed,fields,period),["Fixed · 2028-02-01 – 2028-02-29","Region · Unfiltered"]);
});
test("distinguish absent data, empty selections and conflicting filters",()=>{
  assert.match(emptyReason({}),/reported/);
  assert.match(emptyReason({lastImportedAt:"2028-03-02"}),/period/);
  assert.match(emptyReason({filters:{region:"West"}}),/filters/);
  assert.match(emptyReason({emptyIntersection:true}),/conflict/);
});
