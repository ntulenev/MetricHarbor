import {test} from "node:test";
import assert from "node:assert/strict";
import {notices} from "../../client/operating-notices.js";

test("the inbox distinguishes datasets in one period and opens each issue once",()=>{
  const datasets=["east","west"].map(id=>({id,name:"Feed "+id,last_imported_at:"2028-01-01",owner_id:"lead"}));
  const evidence={status:"missing_groups",window:{start:"2028-01-01"}};
  const issues=datasets.map(d=>({id:d.id+"-issue",dataset:d.id,evidence}));
  const row={p:{slug:"sample",name:"Sample",admins:[]},health:{datasets,owners:[{id:"lead",name:"Lead"}]},
    issues:[...issues,issues[0]],alerts:[],proposals:[]};
  const items=notices([row],1);
  assert.deepEqual(items.map(i=>i.path),["health/inbox/east-issue","health/inbox/west-issue"]);
  assert.match(items[0].text,/Feed east · missing groups/);
  assert.equal(items[1].owner,"Lead");
});
