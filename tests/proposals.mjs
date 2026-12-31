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
    const privateNote={kind:"incident",from:"2028-02-25",title:"Retry burst",text:"Member event"};
    const description={kind:"description",placement:"above",text:"Member description"};
    const observation=await send(base+"/metrics","POST",{key:"observations",name:"Sample size",owner:"editor",
      description:"Synthetic observations",datasetId:dataset,aggregation:"countRows",
      unit:"rows",precision:0,dimensions:["team"]},201);
    const dual={...tile,title:"Releases and sample size",interval:"day",comparePrevious:false,
      type:"dualAxis",rightAxis:{key:"observations",version:1}};
    await call(validate,{proposal:propose({...dual,rightAxis:{key:"average",version:1}})},"invalid_widget");
    await call(validate,{proposal:propose({...dual,rightAxis:{key:"observations",version:9}})},"unknown_metric");
    await call(validate,{proposal:propose(dual)},"unknown_metric");
    const reference=await send(boards,"POST",{name:"Observation counts"},201);
    const referencePath=boards+"/"+reference.id;
    const sourceTile={id:randomUUID(),title:"Sample size",metricId:observation.id,metricVersion:1,
      type:"kpi",interval:"total",layout:{x:0,y:0,width:4,height:3}};
    const sourcePage={id:randomUUID(),name:"Samples",sections:[
      {id:randomUUID(),name:"Observations",widgets:[sourceTile]}]};
    await send(referencePath+"/draft","PUT",{name:"Observation counts",pages:[sourcePage]},200,1);
    await send(referencePath+"/publish","POST",{},200,2);
    const proposal=propose(tile,{...chart,annotations:[privateNote]},dual,
      {...chart,type:"stackedBar"},{...chart,type:"heatmap"});
    proposal.pages[0].blocks=[description];
    const report=propose({...chart,type:"shareBar",interval:"month",wholeMonths:true,tab:"Share"},{...chart,type:"ring",interval:"total",tab:"Totals"});
    Object.assign(report.pages[0],{compact:true,tables:"hidden",panel:{title:"Composition",defaultTab:"Share"}});
    assert.equal((await call(validate,{proposal:report})).state,"validated");
    report.pages[0].panel.defaultTab="Missing";
    await call(validate,{proposal:report},"invalid_section");
    await call(validate,{proposal:propose({...chart,annotations:[{...privateNote,public:true}]})},"invalid_request");
    const unsafe=structuredClone(proposal);
    unsafe.pages[0].blocks[0].documentation="https://docs.example.invalid/";
    await call(validate,{proposal:unsafe},"invalid_request");
    const requestId=randomUUID(),request={requestId,proposal};
    const before=await send(boards+"?draft=true");
    const result=await call(validate,{proposal});
    assert.equal(result.state,"validated");
    assert.deepEqual(result.widgets.map(w=>w.type),["kpi","line","dualAxis","stackedBar","heatmap"]);
    assert.deepEqual(result.widgets.slice(0,2).map(w=>w.layout.x),[0,4]);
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
    const rewritten=structuredClone(proposal);
    rewritten.pages[0].blocks[0].text="Changed after submission";
    await call(submit,{requestId,proposal:rewritten},"duplicate_key");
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
    assert.equal(pending.widgets,5);
    await review(undefined,428);
    const adopt={action:"adopt",audienceRevision:project.revision};
    await decide(1,adopt,403);
    const first=await review(1);
    assert.equal(first.proposal.revision,2);
    assert.equal(first.readings.length,6);
    const proposedSection=first.proposal.candidate.design.pages[0].sections[0];
    assert.equal(proposedSection.blocks[0].text,description.text);
    assert.equal(proposedSection.widgets[1].annotations[0].title,privateNote.title);
    assert.ok(first.readings[0].points[0].value>0);
    assert.ok(first.readings[1].points.length>1);
    assert.equal(first.metrics.length,2);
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
    const approve=(dashboard,revision,expected)=>send(base+"/public-approvals","PUT",{
      publications:[{dashboard,revision}]
    },200,expected);
    const [existing]=await send(boards);
    const shared=await approve(existing.id,existing.revision,project.revision);
    const visitor=origin+"/public/v2/projects/"+shared.publicAddress;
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
    const page=live.design.pages[0];
    const axis=page.sections[0].widgets[2];
    const seriesPath="/pages/"+page.id+"/series?publication=2&from=2028-02-23&to=2028-03-01";
    const series=await send(draftPath+seriesPath);
    assert.equal(Object.keys(series).length,6);
    assert.equal(series[axis.id].unit,"releases");
    assert.equal(series[axis.rightAxis.id].unit,"rows");
    assert.equal(series[axis.rightAxis.id].points.length,7);
    const right=await send(draftPath+seriesPath+"&start=3&count=1");
    assert.deepEqual(Object.keys(right),[axis.rightAxis.id]);
    assert.equal((await fetch(visitor+"/dashboards/"+accepted.dashboard+seriesPath)).status,404);
    const approved=await approve(accepted.dashboard,live.revision,audience);
    const publicPage=await fetch(visitor+"/dashboards/"+accepted.dashboard+seriesPath);
    assert.equal(publicPage.status,200);
    assert.equal((await publicPage.json())[axis.rightAxis.id].unit,"rows");
    console.log("Stacked, heatmap and dual-axis review, publishing, paging and public readings passed");
    assert.equal((await fetch(visitor+"/dashboards/"+accepted.dashboard)).status,200);
    const published=(await send(inbox))[0];
    assert.equal(published.publishedRevision,2);
    assert.notEqual(published.publisher,accepted.decidedBy);
    assert.equal(published.publisher,sql("select id from users where subject='editor'"));
    assert.equal(sql("select count(*) from proposal_publications"),"1");
    const context=draftPath+"/context?publication=";
    const external=await connect("client","catalog-viewer");
    const axisReading=await call("get_widget_data",{dashboardId:accepted.dashboard,widgetId:axis.rightAxis.id,
      from:"2028-02-23",to:"2028-03-01"},null,external);
    assert.equal(axisReading.unit,"rows");
    const publication={dashboardId:accepted.dashboard,publication:2};
    const tool="get_dashboard_context";
    const outside=async()=>await (await fetch(visitor+"/dashboards/"+accepted.dashboard)).json();
    const hidden=value=>{
      const text=JSON.stringify(value);
      assert.ok(!text.includes(privateNote.text)&&!text.includes(description.text));
    };
    hidden(await outside());
    hidden(await (await fetch(visitor+"/dashboards")).json());
    hidden(await call("list_dashboards",{},null,external));
    assert.deepEqual((await call(tool,publication,null,external)).sections,[]);
    await call(tool,publication,"forbidden",author);
    await call(tool,publication,"forbidden",await connect("client","isolated-helper"));
    await grant("isolated-reader","viewer",spare.id);
    await call(tool,publication,"not_found",await connect("client","isolated-reader"));
    const memberView=await send(context+"2","GET",undefined,200,null,reader);
    assert.equal(memberView.sections[0].blocks[0].text,description.text);
    assert.equal(memberView.sections[0].widgets[0].annotations[0].text,privateNote.text);
    const sharedText={kind:"success",placement:"below",text:"**Queue restored**",public:true,
      documentation:"https://docs.example.invalid/releases",dashboard:before[0].id};
    const sharedNote={kind:"maintenance",from:"2028-02-27",through:"2028-02-29",group:"Platform",
      title:"Queue updates",text:"Scheduled restart",public:true};
    const design=structuredClone(live.design);
    const section=design.pages[0].sections[0];
    const save=(status,who=editor)=>send(draftPath+"/draft","PUT",design,status,2,who);
    section.blocks.push({...sharedText,dashboard:randomUUID()});
    await save(422);
    section.blocks[1]={...sharedText,documentation:"javascript:alert(1)"};
    await save(422);
    section.blocks[1]=sharedText;
    section.widgets[1].annotations.push({...sharedNote,through:"2028-01-01"});
    await save(422);
    section.widgets[1].annotations[1]=sharedNote;
    await save(403,reader);
    await save(403,machine);
    await save(200);
    await save(412);
    assert.deepEqual((await call(tool,publication,null,external)).sections,[]);
    assert.equal((await outside()).revision,2);
    await send(publish+"?audienceRevision="+approved.revision,"POST",{},200,3);
    assert.equal((await fetch(visitor+"/dashboards/"+accepted.dashboard)).status,404);
    const renewed=await approve(accepted.dashboard,4,approved.revision);
    await call(tool,publication,"stale_revision",external);
    await send(context+"2","GET",undefined,412);
    const visible=await outside();
    hidden(visible);
    const visitorSection=visible.design.pages[0].sections[0];
    assert.equal(visitorSection.blocks.length,1);
    assert.equal(visitorSection.blocks[0].dashboard,null);
    assert.equal(visitorSection.blocks[0].text,sharedText.text);
    assert.equal(visitorSection.widgets[1].annotations.length,1);
    assert.equal(visitorSection.widgets[1].annotations[0].text,sharedNote.text);
    const scoped=await call(tool,{...publication,publication:4},null,external);
    hidden(scoped);
    assert.equal(scoped.sections[0].blocks[0].dashboard,null);
    assert.equal(scoped.sections[0].widgets[0].annotations[0].group,"Platform");
    const rest=await send(context+"4","GET",undefined,200,null,await token("catalog-viewer"));
    assert.deepEqual(rest,scoped);
    const prior=await send(base+"/workspace/history/"+randomUUID(),"POST",{dashboard:accepted.dashboard});
    assert.ok(JSON.stringify(prior.items[0].design).includes(sharedText.text));
    assert.ok(!JSON.stringify(prior.items[1].design).includes(sharedText.text));
    assert.equal(sql("select count(*) from audit_entries where action='dashboard.context.publish'"+
      " and resource='"+accepted.dashboard+"/revisions/4'"),"1");
    console.log("Dashboard text, event history, draft isolation, external visibility and scoped MCP passed");
    assert.equal(sql("select count(*) from proposal_publications"),"2");
    console.log("Review, source and audience changes, private adoption and publication attribution passed");
    await send(base+"/anonymous-viewer","PUT",{enabled:false},200,renewed.revision);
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
