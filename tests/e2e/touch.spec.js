import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { isolated } from "../../build/isolated.mjs";

test("inspect long category names and signed values on a touch screen",async({browser})=>{
  const mobile=await browser.newContext({hasTouch:true,viewport:{width:360,height:800}});
  const page=await mobile.newPage();
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  try{
    await isolated(async({origin,sql,restart})=>{
      sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
      await restart(true);
      await page.route("**/pages/*/series?*",async route=>{
        const response=await route.fetch();
        const json=await response.json();
        for(const chart of Object.values(json)){
          if(chart.interval!=="total"||!chart.points[0]?.group)continue;
          chart.points=Array.from({length:12},(_,i)=>({
            group:"A long category with a shared prefix · "+(i+1)+(i<3?" · group":""),
            date:null,value:-10-i,exactValue:String(-10-i)
          }));
        }
        await route.fulfill({response,json});
      });
      await page.goto(origin);
      await page.getByRole("link",{name:"Online Store",exact:true}).click();
      await page.getByRole("link",{name:"Sales overview",exact:true}).click();
      const bar=page.locator(".widget-body").filter({has:page.locator(".plot")}).last();
      const plot=bar.locator(".plot");
      await expect(plot.locator("svg")).toBeVisible();
      await expect(bar.locator(".category-index span")).toHaveCount(3);
      await expect(plot.locator("svg text").filter({hasText:/^#[1-3]$/})).toHaveCount(3);
      await bar.getByRole("button",{name:"Next range"}).click();
      await expect(plot.locator("svg text").filter({hasText:/….*[456]$/})).toHaveCount(3);
      await plot.tap();
      const reading=bar.locator(".chart-reading");
      await expect(reading).toContainText("A long category with a shared prefix");
      await expect(reading).toContainText(/-1[3-9]/);
      const box=await reading.boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x+box.width).toBeLessThanOrEqual(360);
      await plot.tap();
      await expect(reading).toBeHidden();
      await bar.locator("summary").click();
      await expect(bar.locator("tbody tr")).toHaveCount(12);
      expect(errors).toEqual([]);
    });
  }finally{await mobile.close();}
});
