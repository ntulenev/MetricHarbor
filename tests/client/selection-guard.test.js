import assert from "node:assert/strict";
import test from "node:test";
import {defaultsOnly,selectionStatus,validBindings} from "../../client/selection-guard.js";

test("only personal defaults are needed unless restoring a non-default or older view reference",()=>{
  assert.equal(defaultsOnly(null),true);
  assert.equal(defaultsOnly({selectionScope:{}}),true);
  assert.equal(defaultsOnly({selectionScope:{view:"mine",wasDefault:true}}),true);
  assert.equal(defaultsOnly({selectionScope:{view:"team",wasDefault:false}}),false);
  assert.equal(defaultsOnly({selectionScope:{view:"old"}}),false);
});

test("history needs the same account, board, publication and saved view",()=>{
  const scope={account:"reader",dashboard:"orders",page:"regions",publication:7};
  const item={id:"west",page:"regions",publication:7,revision:2};
  const state={reloadPeriod:{},selectionScope:{...scope,view:"west",revision:2}};
  assert.equal(selectionStatus(state,scope,[item]),"restore");
  for(const key of Object.keys(scope))
    assert.equal(selectionStatus(state,{...scope,[key]:"other"},[item]),"review");
  assert.equal(selectionStatus(state,scope,[]),"review");
  assert.equal(selectionStatus(state,scope,[{...item,revision:3}]),"review");
  assert.equal(selectionStatus(null,scope,null),"unavailable");
  assert.equal(selectionStatus(null,scope,[]),"default");
  assert.equal(selectionStatus({usePublished:7},scope,null),"published");
  assert.equal(selectionStatus({usePublished:6},scope,null),"unavailable");
});

test("one unavailable binding or retired choice blocks the entire selection",()=>{
  const period={"filter.region":["north","south"],"filter.city":"port"};
  const fields=new Map([["region",{enumerated:true,choices:new Set(["north","south"])}]]);
  assert.equal(validBindings(period,fields),false);
  fields.set("city",{enumerated:false});
  assert.equal(validBindings(period,fields),true);
  fields.get("region").choices.delete("south");
  assert.equal(validBindings(period,fields),false);
});
