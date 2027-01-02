import assert from "node:assert/strict";
import {test} from "node:test";
import {metricRows} from "../../client/metric-export.js";
import {captureState,sameCapture,sameSource,selectionText,unapplied,captureProblems,captureQuery,changes,
  editionReferences,hasGroups,reportGroup,reportRows,reviewLabel,revisionQuery} from "../../client/edition-data.js";

test("partial sums stay visible in exports and changes with equal totals",()=>{
  const point={date:"2028-02-29",exactValue:"20"};
  const partial={...point,missingSummand:true};
  const data={points:[partial,{...point,date:"2028-03-01"}],previous:{exactValue:"5",missingSummand:true}};
  for(const [keys,first,second] of [reportRows({readings:[{data}]},false),metricRows("Sales","Orders",1,{}, {},data)]){
    assert.equal(first[keys.indexOf("Partial sum")],"Yes");
    assert.equal(first[keys.indexOf("Previous partial sum")],"Yes");
    assert.equal(second[keys.indexOf("Partial sum")],"");
  }
  assert.equal(changes([point],[partial])[0].state,"Changed");
  assert.equal(changes([partial],[partial])[0].state,"Unchanged");
});

test("short IDs distinguish same-prefix reports, including shared original references",()=>{
  const first="abcdef01-0000-4000-8000-000000000001";
  const second="abcdef01-0000-4000-8000-000000000002";
  const third="abcdef01-0000-4000-8000-000000010001";
  const label=editionReferences([{id:first},{id:second,previous:first}]);
  assert.equal(label(first),"abcdef01…0001");
  assert.equal(label(second),"abcdef01…0002");
  const full=editionReferences([{id:first},{id:third}]);
  assert.equal(full(first),first);
  assert.equal(full(third),third);
  assert.equal(editionReferences([{id:first},{id:"abcdefgh",previous:first}])(first),"abcdef01");
});

test("export checks the capture even when a replacement has the same revision",()=>{
  const saved={id:"a",dashboard:"d",page:"p",publication:3,revision:2,status:"published",
    capturedAt:"2028-03-01T10:00:00.000001Z"};
  assert.ok(sameCapture(saved,{...saved}));
  for(const change of [{capturedAt:"2028-03-01T10:00:00.000002Z"},{id:"b"},{revision:3},
    {status:"withdrawn"},{dashboard:"other"},{page:"q"},{publication:4},{previous:"c"}])
    assert.equal(sameCapture(saved,{...saved,...change}),false);
});

test("report selection preserves dates and repeated linked restrictions only",()=>{
  const q=new URLSearchParams(captureQuery("board","page",7,{from:"2028-02-29",to:"2028-03-01",
    "filter.a":["North","West"],"filter.b":"0",privateNote:"personal"}));
  assert.deepEqual(q.getAll("filter.a"),["North","West"]);
  assert.equal(q.get("filter.b"),"0");
  assert.equal(q.get("to"),"2028-03-01");
  assert.equal(q.get("publication"),"7");
  assert.equal(q.has("privateNote"),false);
});

test("capture CSV distinguishes missing values and exact decimals from live data",()=>{
  const data={metricKey:"orders",version:2,filters:{region:"West"},points:[
    {exactValue:"0"},{exactValue:"0.10000000000000001"},{exactValue:null}]};
  const edition={title:"Summary",readings:[{title:"Orders",data},{title:"Empty",data:{...data,points:[]}}]};
  const [heads,...rows]=reportRows(edition,false);
  assert.deepEqual(rows.map(row=>row[heads.indexOf("Exact value")]),["0","0.10000000000000001",null,undefined]);
  assert.equal(rows[0][0],"As reviewed");
  assert.equal(reportRows(edition,true)[1][0],"Live now");
});

test("a correction replays the original period, selection and source",()=>{
  const q=new URLSearchParams(revisionQuery({dashboard:"board",page:"A",publication:3,id:"original",
    selection:{from:"2028-02-29",to:"2028-03-01",filters:{area:"West",empty:""},anyOf:{team:["A","B"]}}}));
  assert.equal(q.get("previous"),"original");
  assert.equal(q.get("filter.area"),"West");
  assert.equal(q.get("filter.empty"),"");
  assert.deepEqual(q.getAll("filter.team"),["A","B"]);
  assert.equal(q.get("to"),"2028-03-01");
});

test("capture confirms the applied selection and preserves all repeated values",()=>{
  const applied={from:"2028-01-01",to:"2028-02-01","filter.a":["West","East"]};
  const form=new FormData();
  form.set("from",applied.from);
  form.set("to",applied.to);
  const changes=new Map([["filter.a",["East","West"]]]);
  assert.equal(unapplied(applied,form,changes),false);
  assert.equal(unapplied(applied,form,new Map([["filter.a",["East"]]])),true);
  form.set("from","2028-01-02");
  assert.equal(unapplied(applied,form,changes),true);
  assert.equal(selectionText({selection:{}}),"All page values");
  const selectionLabels={a:"Store",b:"Store"};
  assert.notEqual(selectionText({selection:{filters:{a:"West"}},selectionLabels}),
    selectionText({selection:{filters:{b:"West"}},selectionLabels}));
  assert.equal(selectionText({selection:{anyOf:{a:["West","East"]}},selectionLabels:{a:"Store"}}),"Store = West or East");
});

test("a stale correction cannot use a later capture or a different selection",()=>{
  const source={id:"old",status:"published",selection:{filters:{store:"West"}},capturedAt:"2028-03-01"};
  const current={...source,id:"new",previous:"old",originalAvailable:true,capturedAt:"2028-03-02"};
  assert.equal(sameSource(current,source),true);
  assert.equal(sameSource({...current,originalAvailable:false},source),false);
  assert.equal(sameSource(current,{...source,capturedAt:"2028-03-03"}),false);
  assert.equal(sameSource(current,{...source,selection:{}}),false);
});

test("withdrawn reports keep their approval state and calculation evidence in CSV",()=>{
  const data={points:[{date:"2028-01-02",exactValue:"43"}],sparkline:[{date:"2028-01-01",exactValue:"23"}],
    goal:{direction:"atLeast",target:"42"},previous:{exactValue:"26"}};
  const calculation={analysis:{mode:"cumulative",weekdays:[1,2],holidays:["2028-01-03"]},groupBy:"region"};
  const edition={status:"withdrawn",readings:[{data,calculation},{data}]};
  const [headers,row,legacy]=reportRows(edition,false);
  assert.equal(row[0],"Withdrawn draft");
  assert.equal(captureState(edition).file,"withdrawn-draft");
  assert.equal(reportRows({...edition,publishedAt:"2028-01-10"},false)[1][0],"Withdrawn publication");
  assert.equal(legacy[headers.indexOf("Calculation")],"Unknown");
  for(const [name,value] of Object.entries({"Calculation":"cumulative","Previous exact value":"26",
    "Excluded dates":"2028-01-03","Group by":"region","Target":"42","Daily trend":'[["2028-01-01","23"]]'}))
    assert.equal(row[headers.indexOf(name)],value);
});

test("a gap yields to grouped rows without counting a null as an added measurement",()=>{
  const date="2028-01-03",gap={date,gap:true,group:null,exactValue:null};
  const points=[{date,group:null,exactValue:null},{date,group:"North",exactValue:"0"}];
  const rows=changes([gap],points);
  assert.deepEqual(rows.map(row=>row.point),points);
  assert.deepEqual(rows.map(row=>row.state),["Unchanged","Added"]);
  assert.deepEqual(changes(points,[gap]).map(row=>row.state),["Unchanged","Missing"]);
  assert.equal(changes([gap],[gap])[0].state,"Unchanged");
  const [headers,row]=reportRows({readings:[{grouped:true,data:{points:[gap]}}]},false);
  assert.equal(row[headers.indexOf("Group state")],"Calendar gap");
  assert.notEqual(reportGroup(true,gap),reportGroup(true,{group:"(Calendar gap)"}));
});

test("capture preflight names unsupported sections and widgets and checks the aggregate limit",()=>{
  const widgets=["kpi","bar","line","stackedBar","heatmap","ring","labelBar","availability"]
    .map(type=>({type,title:type}));
  const problems=items=>captureProblems({sections:[{widgets:items}]});
  assert.deepEqual(problems([...widgets,...widgets]),[]);
  assert.match(problems([...widgets,...widgets,widgets[0]])[0],/17.*16/);
  assert.match(problems([])[0],/No aggregate/);
  assert.deepEqual(problems([{type:"table",title:"Orders"},{type:"dualAxis",title:"Time"},
    {type:"bar",title:"Buckets",interval:"hour",record:{},ranking:{}}]),
    ["Orders · table","Time · dual axis","Buckets · hourly readings, record details, ranking"]);
  assert.deepEqual(captureProblems({sections:[{name:"Details",visibility:"records",widgets},
    {name:"Goals",year:2028,widgets}]}),["Details · record section","Goals · planning year"]);
});

test("approval names disambiguate dashboards, team sources and corrections",()=>{
  const item={id:"draft-id",status:"draft",title:"Overview",dashboardName:"Readings",viewName:"North",
    from:"2028-02-01",to:"2028-03-01",previous:"prior-id"};
  assert.match(reviewLabel(item),/^Preview draft .*Readings .*Overview .*North .*2028-02-01.*Correction/);
  assert.notEqual(reviewLabel(item),reviewLabel({...item,dashboardName:"Quality"}));
  assert.match(reviewLabel({...item,status:"published"}),/^Open report/);
});

test("group state, capture lineage and effective restrictions survive reviewed and live CSV",()=>{
  const data={points:[{group:null,exactValue:"0"},{group:"",exactValue:"12"},{group:"orders",exactValue:"8"},
    {group:"(Missing)",exactValue:"8"},{group:"All",exactValue:"8"}],pageFilters:{site:"West"},
    pageAnyOf:{region:["NW","SW"]},localFilters:{region:"NW"},filters:{site:"West",region:"NW"}};
  const edition={title:"Overview",status:"published",dashboardName:"Readings",viewName:"North",
    selection:{from:"2028-02-28",to:"2028-03-01",anyOf:{region:["NW","SW"]}},
    capturedAt:"2028-03-02",incomplete:true,reason:"Late delivery",previous:"original",
    readings:[{data,grouped:true},{data:{points:[{group:null,exactValue:"20"}]},grouped:false}]};
  const [heads,...rows]=reportRows(edition,false);
  const column=name=>rows.map(r=>r[heads.indexOf(name)]);
  assert.deepEqual(column("Group state"),["Missing","Empty","Value","Value","Value","Ungrouped"]);
  assert.deepEqual(column("Group"),[null,"","orders","(Missing)","All",null]);
  assert.equal(column("Previous edition")[0],"original");
  assert.equal(column("Team view")[0],"North");
  assert.equal(column("Selection from")[0],"2028-02-28");
  assert.deepEqual(JSON.parse(column("Selection filters")[0]),edition.selection.anyOf);
  assert.deepEqual(JSON.parse(column("Widget filters")[0]),data.localFilters);
  assert.deepEqual(JSON.parse(column("Page filters")[0]),{site:"West",region:["NW","SW"]});
  const [,live]=reportRows({...edition,capturedAt:"2028-03-03",reason:null,incomplete:false},true,edition);
  assert.equal(live[heads.indexOf("Original capture UTC")],"2028-03-02");
  assert.equal(live[heads.indexOf("Captured UTC")],"2028-03-03");
  assert.equal(live[heads.indexOf("Capture explanation")],"Late delivery");
  assert.equal(live[heads.indexOf("Capture incomplete")],true);
  assert.equal(live[heads.indexOf("Result incomplete")],false);
  assert.equal(hasGroups({data}),true);
  assert.equal(hasGroups({grouped:true,data:{points:[{group:null}]}}),true);
  assert.equal(hasGroups(edition.readings[1]),false);
  assert.deepEqual(data.points.map(p=>reportGroup(true,p)),
    ["(Missing)","(Empty)","orders",'"(Missing)"','"All"']);
  assert.equal(reportGroup(false,{group:null}),"All");
  const legacy=hasGroups({data:{points:[{group:null}]}});
  assert.equal(legacy,null);
  assert.equal(reportGroup(legacy,{group:null}),"Grouping unavailable");
});

test("changes align by group and period, retaining gaps, decimals and measured zero",()=>{
  const point=(date,group,exactValue)=>({date:"2028-"+date,group,exactValue});
  const before=[point("02-28",null,"20"),point("02-28","","1"),point("02-28","North","2.00"),
    point("02-29",null,null),point("03-01","North","9007199254740992.1")];
  const after=[point("02-28","North","2"),point("02-28",null,"22"),point("02-29",null,"0"),
    point("03-01","North","9007199254740992.2"),point("03-01","East","3")];
  const delta=changes(before,after);
  assert.deepEqual(delta.map(r=>r.state),["Changed","Missing","Unchanged","Added","Changed","Added"]);
  assert.deepEqual([delta[0].before,delta[0].after],["20","22"]);
  assert.deepEqual([delta[3].before,delta[3].after],[null,"0"]);
  assert.equal(changes(after,before)[3].state,"Missing");
  assert.deepEqual(changes(before,before).map(r=>r.state),Array(5).fill("Unchanged"));
});
