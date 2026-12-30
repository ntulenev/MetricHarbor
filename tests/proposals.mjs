import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import {isolated} from "../build/isolated.mjs";

await isolated(async ({origin,token,sql,restart})=>{
  sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
  const owner=await token("owner"),reader=await token("reader"),editor=await token("editor");
  async function send(path,method="GET",body,status=200,revision,who=owner){
    const response=await fetch(origin+"/api/v1/projects"+path,{method,headers:{
      authorization:"Bearer "+who,"content-type":"application/json",
      ...(revision?{"if-match":String(revision)}:{})
    },body:JSON.stringify(body)});
    const result=await response.json();
    assert.equal(response.status,status,method+" "+path+" "+response.status+" "+result.code);
    return result;
  }
  const projects=await send("");
  const project=projects.find(p=>p.slug==="engineering");
  const projectId=project.id,base="/"+projectId,inbox=base+"/proposals",boards=base+"/dashboards";
  const dataset=(await send(base+"/metrics/volume")).schema.id;
  const grant=(subject,profile,source=dataset)=>send(base+"/integrations","POST",{
    subject,profile,datasets:[source],expires:new Date(Date.now()+3600000).toISOString()
  },201);
  const subject="draft-helper";
  const access=await grant(subject,"author");
  const spare=await send(base+"/datasets","POST",{key:"spare",name:"Unpublished",grain:"instant",
    timeZone:"UTC",fields:[{key:"service",name:"Service",type:"text",required:true,keyPart:true},
    {key:"quantity",name:"Quantity",type:"number",required:true,keyPart:false}]},201);
  await grant("isolated-helper","author",spare.id);
  await grant("catalog-viewer","viewer");
  const clients = [];
  async function connect(resource, sub) {
    const client = new Client({ name: "synthetic-check", version: "0.1.0" });
    const transport = new StreamableHTTPClientTransport(
      new URL("/mcp/" + resource, origin),
      {
        requestInit: {
          headers: {
            Authorization: "Bearer " + (await token(sub, "mcp/" + resource)),
          },
        },
      },
    );
    await client.connect(transport);
    clients.push(client);
    return client;
  }
  try {
    const author=await connect("author",subject);
    const list="list_authoring_metrics",validate="validate_dashboard_proposal";
    const submit="submit_dashboard_proposal";
    assert.deepEqual((await author.listTools()).tools.map(t=>t.name).sort(),[list,submit,validate]);
    const call=async(name,args={},code=null,client=author)=>{
      const result=await client.callTool({name,arguments:{projectId,...args}});
      assert.equal(!!result.isError,!!code,name+" "+JSON.stringify(result.structuredContent));
      if(code)assert.equal(result.structuredContent.code,code);
      return result.structuredContent;
    };
    const catalog=(await call(list)).items;
    const metric=catalog.find(m=>m.key==="volume");
    assert.equal(metric.version,1);
    assert.deepEqual(metric.dimensions,["team","service"]);
    assert.equal(metric.aggregation,"sum");
    for(const item of catalog)
      for(const field of ["points","rows","owner","schema","goal","description"])
        assert.equal(field in item,false);
    assert.equal((await call(list,{limit:1})).items.length,1);
    const isolatedAuthor=await connect("author","isolated-helper");
    assert.deepEqual((await call(list,{},null,isolatedAuthor)).items,[]);
    await call(list,{},"forbidden",await connect("author","catalog-viewer"));
    await call(list,{},"forbidden",await connect("author","owner"));
    await call(list,{projectId:projects.find(p=>p.slug==="online-store").id},"not_found");
    await call("query_metric",{},"forbidden");
    await call("upsert_rows",{},"forbidden");
    await call(submit,{},"forbidden",await connect("client",subject));
    const machine=await token(subject);
    for(const path of [boards,base+"/metrics",base+"/datasets"])
      await send(path,"GET",undefined,403,null,machine);
    const tile={key:"volume",version:1,title:"Delivery count",type:"auto",interval:"total",
      calculation:"sum",comparePrevious:true};
    const chart={...tile,title:"Team deliveries",interval:"day",comparePrevious:false,groupBy:"team",filter:"team"};
    const propose=(...widgets)=>({format:1,name:"Team trends",from:"2028-02-23",to:"2028-03-01",
      pages:[{name:"Overview",section:"Activity",widgets}]});
    const proposal=propose(tile,chart);
    const requestId=randomUUID(),request={requestId,proposal};
    const before=await send(boards+"?draft=true");
    const result=await call(validate,{proposal});
    assert.equal(result.state,"validated");
    assert.deepEqual(result.widgets.map(w=>w.type),["kpi","line"]);
    assert.deepEqual(result.widgets.map(w=>w.layout.x),[0,4]);
    await call(validate,{proposal},"unknown_metric",isolatedAuthor);
    await call(validate,{proposal:propose({...chart,filters:{team:"private"}})},"invalid_request");
    await call(validate,{proposal:propose({...chart,version:99})},"unknown_metric");
    await call(validate,{proposal:propose({...tile,calculation:"avg"})},"incompatible_aggregation");
    const count=()=>sql("select count(*) from dashboard_proposals");
    assert.equal(count(),"0");
    const receipt=await call(submit,request);
    assert.equal(receipt.state,"pending");
    assert.equal(receipt.requestId,requestId);
    assert.deepEqual(await call(submit,request),receipt);
    await call(submit,{requestId,proposal:propose(chart)},"duplicate_key");
    assert.equal(count(),"1");
    assert.equal(sql("select count(*) from audit_entries where action='proposal.submit'"),"1");
    assert.deepEqual(await send(boards+"?draft=true"),before);
    assert.equal(JSON.stringify(await send(boards,"GET",undefined,200,null,reader)).includes(proposal.name),false);
    console.log("Scoped authoring, validation, replay and private submission passed");
    await send(base+"/integrations/"+access.id+"/revoke","POST",{},200,access.revision);
    await call(submit,request,"not_found");
  } finally {
    for(const client of clients)await client.close();
  }
});
