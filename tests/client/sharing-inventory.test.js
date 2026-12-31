import assert from "node:assert/strict";
import {test} from "node:test";
import {sharingWorksheet} from "../../client/sharing-inventory.js";
import {csvText,parseCsv} from "../../client/csv.js";

const project={role:"admin",id:"project-id",name:"Sample",publicAddress:"private-address"};
const summary={dashboard:"summary-id",name:"=Sample",revision:4,widgets:2,metrics:2,records:1,
  targets:["operations-id","retired-id"]};
const operations={dashboard:"operations-id",name:"Operations",revision:2,widgets:1,metrics:1,
  records:0,targets:[]};
const inventory={enabled:true,revision:7,dashboards:[summary,operations]};

test("the sharing worksheet includes selected, excluded and unresolved dependencies without link secrets",()=>{
  const selected=new Set(["summary-id"]);
  const current={...inventory,dashboards:[operations,summary]};
  const rows=sharingWorksheet(project,inventory,selected,current);
  const csv=csvText(rows);
  assert.ok(!csv.includes(project.publicAddress));
  const parsed=parseCsv(csv,",");
  const entries=parsed.rows.map(items=>Object.fromEntries(parsed.headers.map((name,i)=>[name,items[i]])));
  assert.ok(entries.every(e=>e["Project ID"]==="project-id"&&e["Project revision"]==="7"));
  assert.ok(entries.every(e=>e.Owner==="Unassigned"&&e.Consumer==="Unknown"&&e.Decision==="Pending"&&
    e["Validation status"]==="Unverified"&&e["Verification step"]));
  const link=entries.find(e=>e["Old route type"]==="Cross-dashboard links");
  assert.equal(link.Dashboard,"'=Sample");
  assert.equal(link["Publication revision"],"4");
  assert.equal(link["Proposed inclusion"],"true");
  assert.equal(link["Missing from proposal"],"operations-id retired-id");
  assert.ok(entries.some(e=>e["Dashboard ID"]==="operations-id"&&e["Proposed inclusion"]==="false"));
  assert.ok(entries.some(e=>e["Old route type"]==="Record links"));
  assert.ok(entries.some(e=>e["Old route type"]==="Public v1 widget data"));
  assert.deepEqual([...selected],["summary-id"]);
  const complete=sharingWorksheet(project,inventory,new Set(["summary-id","operations-id"]),current);
  assert.equal(complete.find(r=>r.includes("Cross-dashboard links")).at(-1),"retired-id");
});

test("private projects with no publications still need a client inventory",()=>{
  const empty={enabled:false,revision:3,dashboards:[]};
  const [headers,...rows]=sharingWorksheet(project,empty,new Set(),empty);
  assert.ok(rows.every(r=>r.length===headers.length&&!r[headers.indexOf("Sharing enabled")]));
  for(const name of ["Visitor bookmarks","Embeds and reverse proxies","Public v1 metric values",
    "Public v1 metric list","PUT /anonymous-viewer","Unknown or unlogged clients"])
    assert.ok(rows.some(row=>row[headers.indexOf("Old route type")]===name));
});

test("only an administrator with a current publication set can export a proposal",()=>{
  for(const role of ["viewer","editor"])
    assert.throws(()=>sharingWorksheet({...project,role},inventory,new Set(),inventory),/access ended/);
  for(const change of [{revision:8},{enabled:false},{dashboards:[summary]},
    {dashboards:[{...summary,revision:5},operations]},{dashboards:[summary,{...operations,dashboard:"other"}]}])
    assert.throws(()=>sharingWorksheet(project,inventory,new Set(),{...inventory,...change}),/Refresh/);
});
