import assert from "node:assert/strict";
import test from "node:test";
import {audienceSummary,documentationLink,inlineText,storyLines,placedBlocks,shiftedBlocks} from "../../client/story-text.js";

test("Publication counts shared and member-only explanations across all pages",()=>{
  const section={blocks:[{public:true}],widgets:[{annotations:[{public:false},{public:true}]}]};
  assert.equal(audienceSummary({pages:[]}),"");
  assert.match(audienceSummary({pages:[{sections:[section]},{sections:[section]}]}),
    /2 members only, 4 eligible for scoped services and, after dashboard approval, visitors/);
});

test("Formatting handles mixed emphasis while markup and links remain literal text",()=>{
  const text="<b>Title</b> [doc](javascript:alert(1))";
  assert.deepEqual(inlineText(text),[{kind:"text",text}]);
  assert.deepEqual(inlineText("**Good** *trend* \x60p90\x60").map(t=>t.kind),
    ["strong","text","em","text","code"]);
  assert.deepEqual(storyLines("## Changes\n- One\n- Two\n\nNext").map(r=>[r.kind,r.lines.length]),
    [["heading",1],["list",2],["paragraph",1]]);
  assert.equal(documentationLink("https://docs.example.invalid/guide"),"https://docs.example.invalid/guide");
  for(const value of [null,"javascript:alert(1)","https://user@docs.example.invalid","//docs.example.invalid","http://x"])
    assert.equal(documentationLink(value),null);
});

test("Section descriptions stay first as blocks move within their side of the grid",()=>{
  const first={placement:"above",kind:"warning"},last={placement:"above",kind:"info"};
  const description={placement:"above",kind:"description"},below={placement:"below",kind:"text"};
  const items=[first,description,below,last];
  const moved=shiftedBlocks(items,first,1);
  assert.deepEqual(placedBlocks(moved,"above"),[description,last,first]);
  assert.deepEqual(placedBlocks(moved,"below"),[below]);
  assert.deepEqual(placedBlocks(items,"above"),[description,first,last]);
});
