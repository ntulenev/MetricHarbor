import test from "node:test";
import assert from "node:assert/strict";
import {topics,guideTopics,pageTopic} from "../../client/nerpa-topics.js";

const reader = ["overview","overview/reports","metrics"];

test("guide topics match the available navigation and never follow a forged admin route",()=>{
  const keys = guideTopics(reader,false,true);
  assert.deepEqual(keys,["projects","overview","board","overview/reports","updates","metrics"]);
  for (const page of ["admin","members","design","backups","integrations","constructor","__proto__"])
    assert.equal(pageTopic(page,"",false,keys),"overview");
  assert.deepEqual(guideTopics([],false,true),["projects"]);
  assert.equal(pageTopic("overview","",true,guideTopics([],true,true)),"admin");
});

test("project help distinguishes pages, report history and editing destinations",()=>{
  const paths = [...reader,"datasets","deliveries","health","members","settings","integrations","audit","backups"];
  const keys = guideTopics(paths,true,true);
  for (const [id,expected] of [["","overview"],["reports","overview/reports"],["report-updates","updates"],
    ["templates","templates"],["proposals","proposals"],["7eb35e32","board"]])
    assert.equal(pageTopic("overview",id,false,keys),expected);
  assert.equal(pageTopic("design","draft",false,keys),"design");
  assert.equal(pageTopic("metrics","new",false,keys),"metricDraft");
  assert.equal(pageTopic("metrics","new",false,guideTopics(reader,false,true)),"metrics");
  assert.ok(keys.includes("accessCheck"));
  assert.equal(pageTopic("overview","setup",false,guideTopics([...reader,"overview/setup"],false,true),"starter"),"starter");
  assert.equal(pageTopic("overview","setup",false,guideTopics(reader,false,true),"starter"),"overview");
  assert.ok(!guideTopics(reader,false,true).includes("accessCheck"));
  for (const key of paths) assert.ok(keys.includes(key));
  const archived = guideTopics(paths,false,false);
  for (const key of ["overview/reports","updates","design","templates","integrations","deliveries","backups"])
    assert.ok(!archived.includes(key));
});

test("every help step has copy and a supported illustration, with a pose change between tips",()=>{
  const poses = new Set();
  for (const {name,tips} of Object.values(topics)) {
    assert.ok(name && tips.length);
    let previous;
    for (const [pose,title,description] of tips) {
      assert.ok(title && description);
      assert.notEqual(pose,previous);
      poses.add(pose);
      previous = pose;
    }
  }
  assert.deepEqual([...poses].sort(),["chart","cheer","look","point","read","think","wave"]);
});
