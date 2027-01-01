import {test,expect} from "@playwright/test";
import {isolated} from "../../build/isolated.mjs";
import {readFileSync} from "node:fs";

test("five active workspaces reconcile delivery windows and operator visibility",async({page})=>{
  await isolated(async({origin,sql,token})=>{
    sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
    const owner=await token("owner"),reader=await token("reader");
    const admin=sql("select id from users where subject='owner'");
    async function send(path,method="GET",body,status=200,who=owner){
      const response=await fetch(origin+"/api/v1/projects"+path,{method,headers:{
        authorization:"Bearer "+who,"content-type":"application/json",
        ...(method==="PUT"?{"if-match":"1"}:{})
      },body:JSON.stringify(body)});
      expect(response.status,path).toBe(status);
      return response.json();
    }
    for(let i=1;i<=3;i++){
      const p=await send("","POST",{admin,name:"Sample "+i,slug:"sample-"+i},201);
      const base="/"+p.id;
      const d=await send(base+"/datasets","POST",{key:"events",name:"Events",grain:"instant",timeZone:"UTC",
        fields:[{key:"quantity",name:"Quantity",type:"number",required:true,keyPart:false}]},201);
      const path=base+"/quality/rules/"+d.id;
      const rule={period:"monthly",graceBusinessDays:2,graceHours:6,minimumRows:1,groupField:null,groups:[]};
      await send(path,"PUT",{...rule,graceBusinessDays:21},400);
      const saved=await send(path,"PUT",rule);
      expect(saved.latest.window.start).toMatch(/-01$/);
      expect(saved.latest.status).toBe("missing_delivery");
      expect((await send(base+"/quality/rules"))[0].rule.graceBusinessDays).toBe(2);
      await send(base+"/workspace/health","GET",undefined,404,reader);
    }
    await page.setViewportSize({width:360,height:800});
    await page.goto(origin);
    for(const name of ["Sign in","owner"])await page.getByRole("link",{name,exact:true}).click();
    await page.getByRole("button",{name:"Operations",exact:true}).press("Enter");
    await expect(page.getByRole("heading",{name:"Operations",exact:true})).toBeVisible();
    await expect(page.locator("article.panel")).toHaveCount(5);
    await page.getByText("Operator inbox",{exact:false}).press("Enter");
    await page.getByRole("button",{name:"Weekly",exact:true}).press("Enter");
    await expect(page.getByText(/last 168 hours/)).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.getByRole("heading",{name:"Sample 1",exact:true}).getByRole("link").click();
    await expect(page.getByText("Reporting window · Missing delivery")).toBeVisible();
  });
});
