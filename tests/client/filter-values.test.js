import test from "node:test";
import assert from "node:assert/strict";
import {asList,describe,matchingOptions,observedValues,labelFilters,resultLimit,filterGroups} from "../../client/filter-values.js";

test("shared controls require explicit opt in, matching dimensions and matching active selections",()=>{
  const field={key:"area",name:"Region",type:"text",enumerated:true,choices:new Set(["West","East"])};
  const fields=new Map([["a",field],["b",{...field,choices:new Set(["East","West"])}],
    ["c",{...field,key:"store"}],["d",{...field,type:"number"}],["e",{...field,choices:new Set(["West"])}]]);
  assert.equal(filterGroups(fields,{},false).size,5);
  assert.deepEqual(filterGroups(fields,{},true).get("a").ids,["a","b"]);
  assert.equal(filterGroups(fields,{"filter.b":"East"},true).size,5);
});

test("filter labels disambiguate duplicate field names without internal identifiers",()=>{
  const bindings=new Map([
    ["a",{name:"Store",source:"Orders"}],
    ["b",{name:"Store",source:"Returns"}],
    ["c",{name:"Region",source:"Orders"}],
    ["d",{name:"Store",source:"Orders"}],
  ]);
  labelFilters(bindings);
  assert.deepEqual([...bindings.values()].map(b=>b.label),
    ["Store · Orders (1)","Store · Returns","Region","Store · Orders (2)"]);
});

test("filter search matches without case sensitivity and retains exact unlisted values",()=>{
  const choices=new Set(["North","South","East, West"]);
  const selected=new Set(["North","Old store"]);
  assert.deepEqual(matchingOptions(choices,selected,"").options,["North","Old store","South","East, West"]);
  assert.deepEqual(matchingOptions(choices,selected,"nor"),{options:["North","nor"],custom:true,truncated:false});
  assert.equal(matchingOptions(choices,selected,"North").custom,false);
  assert.deepEqual(matchingOptions(choices,selected,"Old store").options,["Old store"]);
  assert.deepEqual(asList("East, West"),["East, West"]);
  assert.deepEqual(asList(undefined),[]);
  assert.equal(describe(["one","two"]),"one or two");
  assert.equal(describe([...choices,"another"]),"4 selected");
});

test("filter search can find values outside the first page of options",()=>{
  const choices=new Set(Array.from({length:resultLimit+10},(_,i)=>"Store "+i));
  const first=matchingOptions(choices,new Set(),"");
  assert.equal(first.truncated,true);
  assert.equal(first.options.length,resultLimit);
  const last="Store "+(resultLimit+9);
  assert.deepEqual(matchingOptions(choices,new Set(),last).options,[last]);
});

test("lookup uses the active reader's grouped total for the pinned version and chosen range",async()=>{
  const controller=new AbortController();
  const field={metric:"orders",version:3,key:"store"};
  const request=async(path,method,body,revision,signal)=>{
    assert.equal(method,"GET");
    assert.equal(path,"/metrics/orders/values?from=2026-01-01&to=2026-02-01&interval=total&groupBy=store&version=3");
    assert.equal(signal,controller.signal);
    assert.equal(body,undefined);
    assert.equal(revision,undefined);
    return {points:[{group:null},{group:""},{group:"North"},{group:"East, West"}]};
  };
  assert.deepEqual(await observedValues(request,field,"2026-01-01","2026-02-01",controller.signal),
    ["North","East, West"]);
  await assert.rejects(observedValues(async()=>{throw Error("unavailable");},field,
    "2026-01-01","2026-02-01",controller.signal),/unavailable/);
});

test("visitor choices combine approved widgets with fixed and live dates without a metric fallback",async()=>{
  const controller=new AbortController();
  const field={publicChoices:new Map([
    ["fixed",{path:"/widgets/one/choices/store?publication=2",from:"2026-01-01",to:"2026-02-01"}],
    ["live",{path:"/widgets/two/choices/store?publication=2"}]
  ])};
  const calls=[];
  const request=async(path,method,body,revision,signal)=>{
    assert.equal(signal,controller.signal);
    calls.push(path);
    return path.includes("/one/")?["A","B"]:["B","C"];
  };
  const lookup=()=>observedValues(request,field,"2026-03-01","2026-04-01",controller.signal);
  assert.deepEqual(await lookup(),["A","B","C"]);
  assert.deepEqual(calls,[
    "/widgets/one/choices/store?publication=2&from=2026-01-01&to=2026-02-01",
    "/widgets/two/choices/store?publication=2&from=2026-03-01&to=2026-04-01"
  ]);
  controller.abort();
  await assert.rejects(lookup(),{name:"AbortError"});
  assert.equal(calls.length,2);
});
