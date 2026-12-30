import test from "node:test";
import assert from "node:assert/strict";
import {align,editHistory,copySections,fromPreset} from "../../client/design-tools.js";
import {coverage} from "../../client/widget-scope.js";

const widget=(id,width,height,y)=>({id,layout:{x:1,y,width,height},title:id});
test("duplicate page remaps record targets and axes, preserving external links",()=>{
  let id=0;
  const uid=()=>String(++id);
  const a={...widget("a",6,5,0),record:"b",rightAxis:{id:"axis"},tab:"A",analysis:{weekdays:[1]}};
  const source=[{id:"one",widgets:[a]},{id:"two",widgets:[widget("b",6,5,0)]}];
  const [first,second]=copySections(source,uid);
  const copy=first.widgets[0];
  assert.equal(copy.record,second.widgets[0].id);
  assert.notEqual(copy.rightAxis.id,a.rightAxis.id);
  assert.equal(copySections([source[0]],uid)[0].widgets[0].record,"b");
  const preset=fromPreset(copy,uid,8);
  assert.equal(preset.tab,null);
  assert.equal(preset.record,null);
  assert.equal(preset.layout.y,8);
  preset.analysis.weekdays.push(4);
  assert.deepEqual(a.analysis.weekdays,[1]);
  assert.deepEqual(copy.analysis.weekdays,[1]);
});
test("undo and redo snapshot nested edits and discard diverging history",()=>{
  const design={pages:[{name:"A"}]};
  const edits=editHistory(design);
  design.pages[0].name="B";
  edits.checkpoint(design);
  assert.equal(edits.restore(-1).pages[0].name,"A");
  assert.equal(edits.restore(1).pages[0].name,"B");
  edits.restore(-1);
  edits.checkpoint({pages:[]});
  assert.equal(edits.canRedo(),false);
  for(let n=0;n<40;n++)edits.checkpoint({n});
  for(let n=0;n<30;n++)assert.ok(edits.restore(-1));
  assert.equal(edits.restore(-1),null);
});
test("alignment maintains dimensions and starts below the tallest preceding widget",()=>{
  const items=[widget("A",6,5,2),widget("B",6,7,3),widget("C",4,5,10)];
  align(items);
  assert.deepEqual(items.map(w=>[w.layout.x,w.layout.y]),[[0,0],[6,0],[0,7]]);
  items[0].filterField="region";
  const links=coverage(items,new Map([["region",{label:"Region",ids:["region"]}]]),true);
  assert.deepEqual(links[0].missing,["B","C"]);
  const tall=Array.from({length:28},(_,i)=>widget(String(i),12,40,i));
  assert.throws(()=>align(tall));
  assert.equal(tall[0].layout.x,1);
});
