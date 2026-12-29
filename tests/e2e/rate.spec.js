import {test,expect} from "@playwright/test";
import {randomUUID} from "node:crypto";
import {isolated} from "../../build/isolated.mjs";

test("an editor previews a rate from complete pairs and saves a percentage goal",async({page})=>{
  await isolated(async({origin,token})=>{
    const auth={authorization:"Bearer "+await token("owner"),"content-type":"application/json"};
    const api=async(path,body)=>{
      const response=await fetch(origin+"/api/v1"+path,{method:body?"POST":"GET",headers:auth,
        body:JSON.stringify(body)});
      expect(response.ok,path).toBe(true);
      return response.json();
    };
    const admin=(await api("/me")).account.id;
    const project=await api("/projects",{admin,slug:"delivery",name:"Delivery"});
    const datasets="/projects/"+project.id+"/datasets";
    const source=await api(datasets,{name:"Runs",key:"runs",timeZone:"UTC",grain:"instant",
      fields:["success","attempts"].map(key=>({key,name:key,type:"number",required:true,keyPart:false}))});
    await api(datasets+"/"+source.id+"/imports",{batchId:randomUUID(),schemaVersion:1,mode:"upsert",
      rows:[{observedAt:"2028-02-29T08:00:00Z",success:1,attempts:2},
        {observedAt:"2028-02-29T16:00:00Z",success:8,attempts:8}]});
    await page.goto(origin);
    for(const name of ["Sign in","owner","Delivery","Metrics"])
      await page.getByRole("link",{name,exact:true}).first().click();
    const button=name=>page.getByRole("button",{name,exact:true});
    const label=name=>page.getByLabel(name,{exact:true});
    await button("New metric").click();
    await label("Metric name").fill("Success rate");
    await label("Stable code").fill("success_rate");
    await label("Value field").selectOption("success");
    await label("Calculation").selectOption("ratioOfSums");
    await expect(label("Unit")).toHaveValue("%");
    await expect(label("Denominator field")).toHaveValue("attempts");
    await label("Target direction").selectOption("atLeast");
    await label("Target value").fill("95");
    await page.getByText("Test before saving").click();
    await label("Preview from").fill("2028-02-29");
    await label("Preview until (exclusive)").fill("2028-03-01");
    await button("Test calculation").click();
    await expect(page.locator("output")).toContainText("90 %");
    await expect(page.locator("output")).toContainText("9 / 10");
    await expect(page.locator("output")).toContainText("Missed");
    await button("Save metric").click();
    await button("Revise").click();
    await expect(label("Denominator field")).toHaveValue("attempts");
    await expect(label("Target value")).toHaveValue("95");
  });
});
