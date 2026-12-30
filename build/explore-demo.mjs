import {randomUUID as uid} from "node:crypto";

// Extend only the isolated SQL fixture with two independently published dashboards.
export async function exploreDemo(origin,token){
  const headers={authorization:"Bearer "+await token("owner"),"content-type":"application/json"};
  async function api(path,body,revision,method="GET"){
    const response=await fetch(origin+"/api/v1/projects"+path,{method,headers:{...headers,
      ...(revision?{"if-match":String(revision)}:{})},body:JSON.stringify(body)});
    if(!response.ok)throw Error(path+" "+response.status+" "+await response.text());
    return response.json();
  }
  const project=(await api("")).find(p=>p.slug==="engineering");
  const boards="/"+project.id+"/dashboards";
  const [existing]=await api(boards);
  const items=existing.design.pages.flatMap(p=>p.sections.flatMap(s=>s.widgets));
  const base=items.find(w=>w.type==="line");
  const table=items.find(w=>w.type==="table");
  async function publish(name,pageName,heading,widgets){
    const board=await api(boards,{name},null,"POST");
    const path=boards+"/"+board.id;
    const page={id:uid(),name:pageName,sections:[{id:uid(),name:heading,widgets}]};
    const design={name,pages:[page],start:page.id,from:"2028-02-16",to:"2028-03-01"};
    const draft=await api(path+"/draft",design,board.revision,"PUT");
    await api(path+"/publish",{},draft.revision,"POST");
    return {dashboard:board.id,page:page.id};
  }
  const layout={x:0,y:0,width:12,height:7};
  const detail=await publish("Service breakdown","By service","Release activity",[
    {...table,id:uid(),title:"Releases by service",layout,
      ranking:{sort:"valueDesc",limit:1,highlight:true}},
    {...base,id:uid(),title:"Daily releases",groupBy:table.groupBy,layout:{...layout,y:7,height:6}}
  ]);
  const source=await publish("Stability","Weekly","Release volume",[
    {...base,id:uid(),title:"Weekly releases by team",interval:"week",layout,detail}
  ]);
  return {source,detail,link:origin+"/#"+project.id+"/overview/"+source.dashboard};
}
