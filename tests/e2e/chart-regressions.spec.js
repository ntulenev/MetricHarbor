import {test,expect} from "@playwright/test";
import {readFileSync} from "node:fs";
import {isolated} from "../../build/isolated.mjs";

const seed=readFileSync("src/Persistence/Demo/setup.sql","utf8");
async function open(page,origin){
  await page.goto(origin);
  for(const name of ["Sign in","owner","Online Store","Sales overview"])
    await page.getByRole("link",{name,exact:true}).click();
}

test("both renderers settle before the plot mark and keep tables lazy through resizes",async({page})=>{
  await isolated(async({origin,sql})=>{
    sql(seed);
    await page.addInitScript(()=>{
      window.draws=[];
      const mark=performance.mark.bind(performance);
      performance.mark=(name,options)=>{
        if(name==="harbor-plots"){
          window.draws.push({
            charts:document.querySelectorAll(".plot svg").length,
            timelines:document.querySelectorAll(".plot svg.timeline").length,
            tables:document.querySelectorAll(".widget-body details table").length,
          });
        }
        return mark(name,options);
      };
    });
    await open(page,origin);
    await expect.poll(()=>page.evaluate(()=>window.draws.at(-1))).toEqual({charts:2,timelines:1,tables:0});
    for(const width of [1440,390,1100]){
      await page.setViewportSize({width,height:900});
      await expect.poll(()=>page.locator(".plot").evaluateAll(plots=>plots.length===2&&plots.every(plot=>{
        const svg=plot.querySelector("svg");
        if(!svg||!svg.querySelector("path"))return false;
        const box=svg.getBoundingClientRect();
        return box.width>100 && box.height>100 && Math.abs(box.width-plot.clientWidth)<2 &&
          Math.abs(box.height-plot.clientHeight)<2;
      }))).toBe(true);
      await expect(page.locator(".widget-body details table")).toHaveCount(0);
    }
    const table=page.locator(".widget-body details").first();
    await table.locator("summary").click();
    await expect(table.locator("tbody tr").first()).toBeVisible();
    await table.locator("summary").click();
    await expect(table.locator("table")).toHaveCount(0);
  });
});

test("isolated grouped observations have painted markers and readable strokes in both themes",async({page})=>{
  await isolated(async({origin,sql})=>{
    sql(seed.replace("date '2028-02-16' + i +","date '2028-02-16' + i*7 +")
      .replace("'To', '2028-03-01'","'To', '2028-05-21'")
      .replace("'Interval', bucket,","'Interval', bucket, 'Color', case when pos = 4 then '#fcfdff' end,"));
    await open(page,origin);
    const plot=page.locator(".plot").first();
    for(const width of [1440,390]){
      if(width===390)await page.getByRole("button",{name:"Toggle theme"}).click();
      await page.setViewportSize({width,height:900});
      await expect.poll(()=>plot.locator("svg path").evaluateAll(paths=>paths.filter(path=>{
        const box=path.getBoundingClientRect();
        return path.hasAttribute("transform")&&getComputedStyle(path).fill!=="none"&&box.width>4&&box.height>4;
      }).length)).toBeGreaterThanOrEqual(28);
      const stroke=await plot.locator('path[stroke-width="2.5"]').first().getAttribute("stroke");
      expect(stroke.toLowerCase()).not.toBe(width===1440?"#fcfdff":"#142740");
      await plot.press("Home");
      await expect(page.locator(".chart-reading").first()).toContainText("9 orders");
      await plot.press("Escape");
    }
  });
});

test("wide names keep a complete key and a chart engine outage preserves values",async({page})=>{
  await isolated(async({origin,sql})=>{
    sql(seed.replaceAll("'north'","'WWWWWWWWW1'").replaceAll("'south'","'WWWWWWWWW2'"));
    await open(page,origin);
    const key=page.locator(".chart-key").first();
    await expect(key).toBeVisible();
    for(const n of [1,2])await expect(key).toContainText("WWWWWWWWW"+n);
    await page.route("**/chart-engine.js*",route=>route.abort());
    await page.reload();
    await expect(page.getByText("Chart unavailable.",{exact:false}).first()).toBeVisible();
    await expect(page.locator(".timeline")).toBeVisible();
    const failed=page.locator(".widget-body[data-degraded]");
    await failed.getByText("View values",{exact:true}).click();
    await expect(failed.locator(".values table")).toContainText("WWWWWWWWW2");
    await expect.poll(()=>page.evaluate(()=>performance.getEntriesByName("harbor-degraded").length)).toBe(1);
    expect(await page.evaluate(()=>performance.getEntriesByName("harbor-plots").length)).toBe(0);
  });
});

test("the last range contains only remaining days and missing amounts keep their table",async({page})=>{
  await isolated(async({origin,sql})=>{
    sql(seed);
    let missing=false;
    await page.route("**/pages/*/series?*",async route=>{
      const response=await route.fetch();
      const json=await response.json();
      for(const chart of Object.values(json)){
        if(chart.interval!=="day")continue;
        chart.from=new Date(Date.parse(chart.to)-4018*86400000).toISOString().slice(0,10);
        if(missing)for(const point of chart.points)point.exactValue=point.value=null;
      }
      await route.fulfill({response,json});
    });
    await open(page,origin);
    const range=page.getByRole("group",{name:"Visible range"}).first();
    await expect(range).toContainText("4001–4018 of 4018");
    await expect(range).toContainText("2028-02-29");
    await page.getByRole("button",{name:"Previous range"}).click();
    await expect(range).toContainText("1–4000 of 4018");
    await expect(page.getByText("No values in this window.",{exact:false})).toBeVisible();
    await page.getByRole("button",{name:"Next range"}).click();
    await expect(range).toContainText("4001–4018 of 4018");
    await page.getByRole("button",{name:"Previous range"}).click();
    await expect(range).toContainText("1–4000 of 4018");
    missing=true;
    await page.reload();
    await expect(page.getByText("No numeric values",{exact:false})).toBeVisible();
    await page.getByText("View values",{exact:true}).first().click();
    await expect(page.locator(".values table").first()).toContainText("No value");
  });
});

test("sparse bars open on data and retain an explicitly empty range",async({page})=>{
  await isolated(async({origin,sql})=>{
    sql(seed.replace("'bar', 7,3,5,6, 'total', p.dimension","'bar', 7,3,5,5, 'day', p.detail")
      .replace("'From', '2028-02-16'","'From', '2028-01-01'"));
    await page.goto(origin);
    for(const name of ["Sign in","reader","Engineering","Delivery overview"])
      await page.getByRole("link",{name,exact:true}).click();
    const card=page.locator(".widget-body").filter({has:page.locator(".bar-key")});
    const range=card.locator(".chart-range");
    const paths=card.locator("[data-trace] > path");
    for(const width of [1440,390]){
      if(width===390)await page.getByRole("button",{name:"Toggle theme"}).click();
      await page.setViewportSize({width,height:844});
      await expect(range).toContainText("2028-02");
      await expect(paths).toHaveCount(3);
      await expect.poll(()=>paths.evaluateAll(nodes=>nodes.some(n=>!!n.getAttribute("d")))).toBe(true);
      await expect.poll(()=>card.evaluate(el=>el.scrollHeight-el.clientHeight)).toBeLessThanOrEqual(1);
    }
    await page.emulateMedia({forcedColors:"active"});
    for(const width of [360,768]){
      await page.setViewportSize({width,height:844});
      await expect.poll(()=>card.evaluate(el=>el.scrollHeight-el.clientHeight)).toBeLessThanOrEqual(1);
      const swatches=card.locator(".chart-key .bar-key");
      await expect(swatches).toHaveCount(3);
      await expect.poll(()=>swatches.evaluateAll(keys=>keys.every((key,index)=>{
        const style=getComputedStyle(key);
        return style.backgroundColor!=="rgba(0, 0, 0, 0)"&&
          (index===0||style.backgroundImage.includes("gradient"));
      }))).toBe(true);
    }
    await page.emulateMedia({forcedColors:"none"});
    const back=range.getByRole("button",{name:"Previous range"});
    for(let i=0;i<10&&await back.isEnabled();i++)await back.click();
    await expect(range).toContainText("2028-01-01");
    await expect(card).toContainText("No values in this window");
    await page.setViewportSize({width:1440,height:960});
    await expect(range).toContainText("2028-01-01");
    await card.getByText("View values").click();
    await expect(card.locator(".values tbody tr")).toHaveCount(42);
  });
});

test("a missing designer module leaves published dashboards readable and can be retried",async({page})=>{
  await isolated(async({origin,sql})=>{
    sql(seed);
    const grid="**/designer-grid.js*";
    await page.route(grid,route=>route.abort());
    await open(page,origin);
    await expect(page.locator(".kpi").first()).toContainText("335");
    await page.getByRole("button",{name:"Edit dashboard"}).click();
    await expect(page.getByText("The dashboard designer could not load")).toBeVisible();
    await expect(page.getByRole("link",{name:"Back to dashboards"})).toBeVisible();
    await page.unroute(grid);
    await page.getByRole("button",{name:"Reload page"}).click();
    await expect(page.getByRole("button",{name:"Save draft"})).toBeVisible();
    await expect(page.locator(".grid-stack-item .ui-resizable-handle").first()).toBeAttached();
  });
});
