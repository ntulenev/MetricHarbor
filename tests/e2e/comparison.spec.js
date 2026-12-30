import {test,expect} from "@playwright/test";
import {readFileSync} from "node:fs";
import {isolated} from "../../build/isolated.mjs";

test("only the current comparison can update the result and local note",async({page})=>{
  await isolated(async({origin,sql})=>{
    sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
    await page.goto(origin);
    for(const name of ["Sign in","reader","Online Store","Sales overview"])
      await page.getByRole("link",{name,exact:true}).click();
    const dialog=page.locator("dialog.metric-comparison[open]");
    const open=async()=>{
      await page.locator(".metric-more").first().click();
      await page.getByRole("button",{name:"Compare",exact:true}).click();
      await dialog.getByRole("button",{name:"A metric"}).click();
      await dialog.locator("summary").click();
      await dialog.getByLabel("Remember this comparison in this browser").check();
    };
    await open();
    await dialog.locator("select[name=dimension]").selectOption("store");
    const filter=dialog.locator("select[name=filterValue]");
    const note=dialog.locator("input[name=note]");
    const submit=dialog.getByRole("button",{name:"Compare",exact:true});
    const result=dialog.locator("output");
    const saved=()=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.includes("note/"))
      .map(k=>JSON.parse(localStorage[k]).note));
    for(const action of ["replace","edit","close","manual"]){
      const gate=Promise.withResolvers(),pending=Promise.withResolvers(),done=Promise.withResolvers();
      await page.route("**/metrics/*/values?*north",async route=>{
        const response=await route.fetch();
        pending.resolve();
        await gate.promise;
        try{
          if(action==="edit")await route.fulfill({status:422,json:{code:"invalid_dimension"}});
          else await route.fulfill({response});
        }finally{done.resolve();}
      });
      await filter.selectOption("north");
      await note.fill("First");
      await submit.click();
      await pending.promise;
      if(action==="close"){
        await dialog.getByRole("button",{name:"Close"}).click();
        await open();
      }else{
        await filter.selectOption("south");
        await note.fill("Second");
        if(action==="manual"){
          await dialog.getByRole("button",{name:"A number"}).click();
          await dialog.locator("input[name=baseline]").fill("100");
        }
        if(action!=="edit"){
          await submit.click();
          await expect(result).toContainText(action==="manual"?"Difference 235":"Difference 228");
        }
      }
      gate.resolve();
      await done.promise;
      await page.unrouteAll({behavior:"wait"});
      await page.waitForLoadState("networkidle");
      if(action==="replace")await expect(result).toContainText("south");
      else if(action==="manual")await expect(result).toContainText("Difference 235");
      else await expect(result).toBeEmpty();
      expect(await saved()).toEqual(["Second"]);
    }
    await page.reload();
    await open();
    await expect(note).toHaveValue("Second");
  });
});
