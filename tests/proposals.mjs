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
    const setEditorRole=role=>sql("update memberships set role='"+role+"' where project_id='"+projectId+
      "' and user_id=(select id from users where subject='editor')");
    setEditorRole("editor");
    const path=inbox+"/"+requestId;
    const review=(revision,status=200,who=owner,target=path)=>send(target+"/review","POST",{},status,revision,who);
    const decide=(revision,body,status=200,who=owner,target=path)=>send(target,"PUT",body,status,revision,who);
    for(const who of [reader,machine]){
      await send(inbox,"GET",undefined,403,null,who);
      await review(1,403,who);
      await decide(1,{action:"reject"},403,who);
    }
    const [pending]=await send(inbox+"?limit=1");
    assert.equal(pending.subject,subject);
    assert.equal(pending.grant,access.id);
    assert.equal(pending.dashboard,null);
    assert.equal(pending.widgets,2);
    await review(undefined,428);
    const adopt={action:"adopt",audienceRevision:project.revision};
    await decide(1,adopt,403);
    const first=await review(1);
    assert.equal(first.proposal.revision,2);
    assert.equal(first.readings.length,2);
    assert.ok(first.readings[0].points[0].value>0);
    assert.ok(first.readings[1].points.length>1);
    assert.equal(first.metrics.length,1);
    assert.equal(first.anonymousViewer,false);
    await review(1,412);
    await decide(2,adopt,403,editor);
    await decide(2,{action:"adopt"},428);
    sql("update datasets set last_changed_at=clock_timestamp() where code='releases'");
    await decide(2,adopt,412);
    const rechecked=await review(2);
    const proposalAfter=rechecked.proposal;
    assert.notDeepEqual(proposalAfter.original,proposalAfter.review.sources);
    assert.deepEqual(await send(boards+"?draft=true"),before);
    const shared=await send(base+"/anonymous-viewer","PUT",{enabled:true},200,project.revision);
    const visitor=origin+"/public/v1/projects/"+shared.publicAddress;
    assert.equal((await fetch(visitor+"/proposals")).status,404);
    await decide(3,adopt,412);
    const confirmed=await review(3);
    assert.equal(confirmed.anonymousViewer,true);
    const audience=confirmed.proposal.review.audience;
    const accepted=await decide(4,{action:"adopt",audienceRevision:audience});
    assert.equal(accepted.state,"adopted");
    assert.equal(accepted.decidedBy,confirmed.proposal.review.reviewer);
    assert.equal(accepted.dashboard,confirmed.proposal.candidate.id);
    await decide(5,adopt,412);
    assert.equal((await call(submit,request)).state,"adopted");
    assert.equal((await send(boards+"?draft=true")).length,before.length+1);
    const draftPath=boards+"/"+accepted.dashboard;
    assert.equal((await send(draftPath+"/draft")).revision,1);
    assert.equal((await fetch(visitor+"/dashboards/"+accepted.dashboard)).status,404);
    const publish=draftPath+"/publish";
    await send(publish,"POST",{},428,1);
    await send(publish+"?audienceRevision="+project.revision,"POST",{},412,1);
    const publishConfirmed=publish+"?audienceRevision="+audience;
    await send(publishConfirmed,"POST",{},403,1,reader);
    await send(publishConfirmed,"POST",{},403,1,machine);
    setEditorRole("viewer");
    await send(publishConfirmed,"POST",{},403,1,editor);
    setEditorRole("editor");
    const live=await send(publishConfirmed,"POST",{},200,1,editor);
    assert.equal(live.revision,2);
    assert.equal((await fetch(visitor+"/dashboards/"+accepted.dashboard)).status,200);
    const published=(await send(inbox))[0];
    assert.equal(published.publishedRevision,2);
    assert.notEqual(published.publisher,accepted.decidedBy);
    assert.equal(published.publisher,sql("select id from users where subject='editor'"));
    assert.equal(sql("select count(*) from proposal_publications"),"1");
    await send(draftPath+"/draft","PUT",{...live.design,name:"Updated"},200,2);
    await send(publishConfirmed,"POST",{},200,3);
    assert.equal(sql("select count(*) from proposal_publications"),"2");
    console.log("Review, source and audience changes, private adoption and publication attribution passed");
    await send(base+"/anonymous-viewer","PUT",{enabled:false},200,audience);
    const privateId=randomUUID(),privatePath=inbox+"/"+privateId;
    await call(submit,{requestId:privateId,proposal:propose(tile)});
    const checked=await review(1,200,editor,privatePath);
    assert.equal(checked.anonymousViewer,false);
    const confirmation={action:"adopt",audienceRevision:checked.proposal.review.audience};
    setEditorRole("viewer");
    await decide(2,confirmation,403,editor,privatePath);
    setEditorRole("editor");
    const adopted=await decide(2,confirmation,200,editor,privatePath);
    await send(boards+"/"+adopted.dashboard+"/publish","POST",{},428,1,editor);
    assert.equal(sql("select count(*) from proposal_publications"),"2");
    console.log("Editor role changes and private audience confirmation passed");
    const another={requestId:randomUUID(),proposal};
    const otherPath=inbox+"/"+another.requestId;
    await call(submit,another);
    await review(1,200,owner,otherPath);
    await send(base+"/integrations/"+access.id+"/revoke","POST",{},200,access.revision);
    await call(submit,request,"not_found");
    await review(2,403,owner,otherPath);
    await decide(2,{action:"adopt",audienceRevision:audience},403,owner,otherPath);
    assert.equal((await decide(2,{action:"reject"},200,owner,otherPath)).state,"rejected");
    await review(3,412,owner,otherPath);
    await restart(false);
    const history=await send(inbox);
    assert.deepEqual(history.map(p=>p.state),["rejected","adopted","adopted"]);
    assert.equal(history[1].publishedRevision,null);
    assert.equal(history[2].publishedRevision,4);
    assert.equal(history[2].publisher,accepted.decidedBy);
    console.log("Revocation, rejection, restart and revision history passed");
  } finally {
    for(const client of clients)await client.close();
  }
});
