import {test,expect} from "@playwright/test";
import {build} from "esbuild";

// Use the shipped renderer and styles. The synthetic rows intentionally include
// a missing group, an actual unit-named group, a leap-day gap and equal shares.
test.use({hasTouch:true});

test("special charts keep category, count, zero and date context through inspection",async({page})=>{
  const assets=await build({
    stdin:{contents:`import "./client/app.css"; import "./client/board.css";
      import "./client/advanced.css"; export {reportPlot} from "./client/report-plot.js";`,
      resolveDir:process.cwd()},
    bundle:true,format:"iife",globalName:"chart",write:false,outfile:"synthetic.js"
  });
  await page.setContent(`<div class="widget-body">
    <div id="ring"></div><div id="share"></div><div id="count"></div>
    <div class="metric-tools"><button>Info</button><button>Actions</button></div>
  </div>`);
  for(const file of assets.outputFiles){
    if(file.path.endsWith(".css"))await page.addStyleTag({content:file.text});
    else await page.addScriptTag({content:file.text});
  }
  await page.evaluate(()=>{
    const labels=["North","South","East","West","A long category ".repeat(6),"Other"];
    const draw=(id,type,points)=>{
      const widget={type,groupBy:type==="labelBar"?null:"store"};
      const data={points,unit:"orders",precision:0,interval:type==="ring"?"total":"day",
        from:"2028-02-28",to:"2028-03-02"};
      window.chart.reportPlot(document.getElementById(id),widget,{aggregation:"sum"},data,
        ["#123456","#abcdef"],()=>"",new AbortController().signal);
    };
    draw("ring","ring",labels.map(group=>({group,value:5})));
    draw("share","shareBar",[{date:"2028-02-28",group:null,value:12},
      {date:"2028-02-28",group:"orders",value:8},{date:"2028-03-01",group:"North",value:0}]);
    draw("count","labelBar",[{date:"2028-02-28",value:33}]);
  });
  const ring=page.locator("#ring");
  const reading=ring.locator("output");
  const figure=await ring.locator("svg").boundingBox();
  await page.mouse.move(figure.x+figure.width*.7,figure.y+figure.height*.15);
  await expect(reading).toHaveText("North · 5 orders · 16.6667%");
  await expect(ring.locator("button[data-active]")).toContainText("North");
  await page.mouse.move(1,1);
  await expect(reading).toHaveText("Total · 30 orders");
  const east=ring.getByRole("button",{name:/East/});
  await east.focus();
  await expect(reading).toHaveText("East · 5 orders · 16.6667%");
  await east.press("Enter");
  await expect(east).toHaveAttribute("aria-pressed","true");
  await east.press("Escape");
  await expect(reading).toHaveText("Total · 30 orders");
  await expect(page.locator("#share .report-bars button")).toHaveCount(4);
  await expect(page.getByRole("button",{name:/Missing.*60%/})).toBeVisible();
  await expect(page.getByRole("button",{name:/orders 40%/})).toBeVisible();
  await page.getByRole("button",{name:/02-29.*No observations/}).first().focus();
  await expect(page.locator("#share output")).toContainText("No observations");
  await page.getByRole("button",{name:/Zero total/}).focus();
  await expect(page.locator("#share output")).toContainText("Shares unavailable");
  await expect(page.locator("#count .report-rule")).toHaveText(["0","10","20","30","40"]);
  for(const width of [390,360,195]){
    await page.setViewportSize({width,height:900});
    await page.evaluate(()=>document.documentElement.dataset.theme="dark");
    const south=ring.getByRole("button",{name:/South/});
    await south.tap();
    await expect(reading).toContainText("South · 5 orders");
    await south.press("Escape");
    await expect(ring.getByRole("button",{name:/A long category/})).toBeVisible();
    await expect.poll(()=>page.locator(".widget-body").evaluate(x=>x.scrollWidth-x.clientWidth)).toBeLessThanOrEqual(1);
    expect(await page.locator(".metric-tools button").evaluateAll(buttons=>
      buttons.every(b=>b.getBoundingClientRect().height>=40&&b.getBoundingClientRect().width>=40))).toBe(true);
  }
});
