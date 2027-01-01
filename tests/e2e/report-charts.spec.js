import {test,expect} from "@playwright/test";
import {build} from "esbuild";

// Use the shipped renderer and styles. The synthetic rows intentionally include
// a missing group, an actual unit-named group, a leap-day gap and equal shares.
test.use({hasTouch:true});

let assets;
async function renderCharts(page,content){
  assets??=await build({
    stdin:{contents:`import "./client/app.css"; import "./client/board.css";
      import "./client/advanced.css"; import "./client/report.css";
      export {dashboard} from "./client/edition-dashboard.js"; export {fill} from "./client/charts.js";
      export {reading} from "./client/edition-table.js";
      export {evidence} from "./client/edition-compare.js";
      export {changeSummary} from "./client/edition-summary.js";
      export {render} from "./client/ui.js";
      export {reportPlot,combine} from "./client/report-plot.js";`,
      resolveDir:process.cwd()},
    bundle:true,format:"iife",globalName:"chart",write:false,outfile:"synthetic.js"
  });
  await page.setContent(`<div class="widget-body">${content}</div>`);
  for(const file of assets.outputFiles){
    if(file.path.endsWith(".css"))await page.addStyleTag({content:file.text});
    else await page.addScriptTag({content:file.text});
  }
}

test("summary actions reveal exact rows after the first page and clear Changes only",async({page})=>{
  await renderCharts(page,'<div id="summary"></div>');
  await page.evaluate(()=>{
    const sample=last=>({title:"Orders by area",widget:"orders",calculation:{aggregation:"sum"},grouped:true,
      data:{unit:"orders",precision:0,version:1,metricKey:"orders",from:"2028-03-01",to:"2028-04-01",
        timeZone:"UTC",interval:"total",points:Array.from({length:105},(_,i)=>({
          date:null,group:"Area "+i,exactValue:i===104?last:"0"}))}});
    const a=sample("20"),b=sample("30");
    const entry=window.chart.evidence(a,b);
    const targets=new Map();
    document.body.append(window.chart.reading(b,new Map(),a,false,true,entry.rows,targets));
    window.chart.render(window.chart.changeSummary([entry],(id,index)=>targets.get(id)(index)),
      document.getElementById("summary"));
  });
  const button=page.getByRole("button",{name:"Changes only"});
  await button.click();
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await page.getByRole("button",{name:"1 changed"}).press("Enter");
  await expect(button).toHaveAttribute("aria-pressed","false");
  await expect(page.locator("tbody tr")).toHaveCount(5);
  await expect(page.locator("tbody tr:focus")).toContainText("Area 104");
  await expect(page.locator("tbody tr:focus")).toContainText("+10 orders");
  await page.setViewportSize({width:390,height:844});
  await page.locator(".edition-reading").evaluate(el=>el.parentElement.classList.add("edition-dialog"));
  const delta=page.locator("tbody tr:focus .edition-delta");
  await expect(delta).toHaveCount(1);
  expect(await delta.evaluate(el=>Math.abs(el.querySelector("strong").getBoundingClientRect().left-
    el.querySelector("small").getBoundingClientRect().left))).toBeLessThan(1);
});

test("mobile cards and keyboard order follow the saved grid without reordering tabs",async({page})=>{
  await page.setViewportSize({width:375,height:844});
  await renderCharts(page,'<div id="report"></div>');
  await page.evaluate(()=>{
    const panel={title:"Breakdown",defaultTab:"South"};
    const items=["Right","North","Left","South"].map((title,i)=>({
      widget:String(i),metric:"volume",grouped:false,calculation:{aggregation:"sum"},title,
      layout:{x:[8,4,0,4][i],y:i===1?5:0,width:4,height:5},
      presentation:{type:"labelBar",sectionIndex:0,sectionName:"Regions",...(i%2?{tab:title,panel}:{})},
      data:{metricKey:"volume",unit:"orders",version:1,precision:0,interval:"day",timeZone:"UTC",from:"2028-01-01",
        to:"2028-01-02",points:[{date:"2028-01-01",value:i+1,exactValue:String(i+1)}]}
    }));
    window.chart.dashboard(document.getElementById("report"),items,{me:{}},new AbortController().signal,new Map());
  });
  const report=page.locator("#report");
  await expect(report.locator(".widget-title")).toHaveText(["Left","Breakdown","Right"]);
  await expect(report.getByRole("group",{name:"Breakdown"}).getByRole("button")).toHaveText(["North","South"]);
  await report.getByRole("button",{name:"2028-01-01 · orders 3"}).focus();
  await page.keyboard.press("Tab");
  await expect(report.getByText("View values",{exact:true}).first()).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(report.getByRole("button",{name:"North",exact:true})).toBeFocused();
  await report.getByRole("button",{name:"Exact values"}).click();
  await expect(report.locator("h3")).toHaveText(["Left volume v1","North volume v1","South volume v1","Right volume v1"]);
});

test("saved series keep distinct keys on the report surface at all review widths",async({page})=>{
  await renderCharts(page,'<dialog open class="edition-dialog"><div class="edition-display" id="series"></div></dialog>');
  for(const theme of ["light","dark"]){
    await page.evaluate(theme=>{
      document.documentElement.dataset.theme=theme;
      window.seriesController?.abort();
      window.seriesController=new AbortController();
      const points=["Central","Coastal route with an extended name","Route 14","Route 15"].map((group,i)=>
        ({group,date:"2028-02-01",value:i+1,exactValue:String(i+1)}));
      const items=["line","bar"].map((type,i)=>({widget:type,metric:"volume",grouped:true,
        calculation:{aggregation:"sum",groupBy:"region"},title:type,layout:{x:0,y:i*7,width:12,height:7},
        presentation:{type,sectionIndex:0,sectionName:"Regions"},
        data:{unit:"orders",version:1,precision:0,interval:"day",timeZone:"UTC",from:"2028-02-01",
          to:"2028-02-02",points}}));
      window.chart.dashboard(document.getElementById("series"),items,{me:{}},window.seriesController.signal,new Map());
    },theme);
    const keys=page.locator("#series .chart-key button[aria-pressed]");
    await expect(keys).toHaveCount(8);
    for(const width of [390,768,1440]){
      await page.setViewportSize({width,height:900});
      const contrast=()=>keys.evaluateAll(buttons=>{
        const luminance=color=>color.match(/\d+/g).slice(0,3).reduce((sum,value,i)=>{
          const c=value/255;
          return sum+[0.2126,0.7152,0.0722][i]*(c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4);
        },0);
        return Math.min(...buttons.map(button=>{
          const a=luminance(getComputedStyle(button).backgroundColor);
          const b=luminance(getComputedStyle(button.firstElementChild).color);
          return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
        }));
      });
      await expect.poll(contrast).toBeGreaterThanOrEqual(3);
      // The grid extends into the dialog padding. Check actual scroll surfaces and each key row.
      await expect.poll(()=>page.locator(".edition-dialog,.chart-key").evaluateAll(nodes=>
        Math.max(...nodes.map(el=>el.scrollWidth-el.clientWidth)))).toBeLessThanOrEqual(1);
    }
    await keys.first().press("Enter");
    await expect(keys.first()).toHaveAttribute("aria-pressed","false");
  }
});

test("historical panels keep saved tabs, combined values, collapse and a legacy fallback",async({page})=>{
  await renderCharts(page,'<div id="report"></div><div id="legacy"></div>');
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.evaluate(()=>{
    const panel={title:"Breakdown",defaultTab:"South"};
    const items=["North","South"].map((tab,i)=>({
      widget:String(i),metric:"volume",grouped:false,calculation:{aggregation:"sum",analysis:{}},
      title:tab+" orders",layout:{x:0,y:i*5,width:12,height:5},
      presentation:{type:"labelBar",tab,panel,sectionIndex:0,sectionName:"Regions",collapsed:true},
      data:{unit:"orders",version:1,precision:0,interval:"day",timeZone:"UTC",from:"2028-01-01",
        to:"2028-01-02",points:[{date:"2028-01-01",value:i+1,exactValue:String(i+1)}]}
    }));
    const matrix=items.map((item,i)=>({...item,widget:"matrix"+i,
      data:{...item.data,filters:{region:i?"south":"north"},stale:!!i},
      presentation:{...item.presentation,sectionIndex:1,sectionName:"All regions",collapsed:false,
        panel:{...panel,help:"Review each region.",mode:"matrix",totals:true}}}));
    const draw=(name,rows)=>window.chart.dashboard(document.getElementById(name),rows,{me:{}},
      new AbortController().signal,new Map());
    draw("report",[...items,...matrix]);
    draw("legacy",[{...items[0],presentation:null}]);
  });
  const report=page.locator("#report");
  await expect(report.locator(".combined-report table")).toContainText("Total");
  await expect(report.getByText("Review each region.",{exact:true})).toHaveCount(1);
  await expect(report).toContainText("South · region = south · Stale");
  await expect(report.getByRole("button",{name:"South",exact:true})).toHaveCount(0);
  await report.getByText("Regions",{exact:true}).click();
  const tabs=report.getByRole("group",{name:"Breakdown",exact:true});
  await expect(tabs.getByRole("button",{name:"South"})).toHaveAttribute("aria-pressed","true");
  await tabs.getByRole("button",{name:"North"}).click();
  await expect(tabs.getByRole("button",{name:"North"})).toHaveAttribute("aria-pressed","true");
  await expect(report.getByRole("button",{name:"2028-01-01 · orders 1"})).toBeVisible();
  await report.getByRole("button",{name:"Exact values"}).click();
  await expect(report.locator(".edition-reading")).toHaveCount(4);
  await expect(page.locator("#legacy")).toContainText("Chart settings were unavailable");
  await expect(page.locator("#legacy .edition-reading")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("special charts keep category, count, zero and date context through inspection",async({page})=>{
  await renderCharts(page,`<div id="ring"></div><div id="share"></div><div id="count"></div>
    <div class="metric-tools"><button>Info</button><button>Actions</button></div>`);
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
  await expect(page.locator("#share .report-bars button")).toHaveCount(3);
  await expect(page.getByRole("button",{name:/Missing.*60%/})).toBeVisible();
  await expect(page.getByRole("button",{name:/orders 40%/})).toBeVisible();
  await page.getByRole("button",{name:/02-29.*No observations/}).first().focus();
  await expect(page.locator("#share [role=status]")).toContainText("No observations");
  await expect(page.locator("#share .stack-choice strong")).toHaveText(Array(3).fill("No observation"));
  await page.getByRole("button",{name:/Zero total/}).focus();
  await expect(page.locator("#share [role=status]")).toContainText("Shares unavailable");
  await expect(page.locator("#share .stack-choice").filter({hasText:"North"})).toContainText("0 orders");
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

for(const theme of ["light","dark"]){
  test("subpixel stacks and zero categories stay inspectable in "+theme,async({page})=>{
    await page.setViewportSize({width:420,height:900});
    await renderCharts(page,'<div id="share"></div><div id="ring"></div>');
    await page.evaluate(theme=>{
      document.documentElement.dataset.theme=theme;
      const groups=["East","Hills","Isles","Lake","Marsh","North","Plain","South","Valley","West"];
      const values=groups.map(group=>({group,value:group==="Valley"?1:50}));
      const points=["2028-01-01","2028-01-02"].flatMap(date=>values.map(p=>({...p,date})));
      const palette=["--chart-line","--chart-coral","--chart-violet","--chart-gold","--chart-teal"].map(
        name=>getComputedStyle(document.documentElement).getPropertyValue(name).trim());
      const render=(id,type,points,interval)=>window.chart.reportPlot(document.getElementById(id),
        {type,groupBy:"region"},{aggregation:"sum"},
        {points,interval,precision:0,unit:"orders",from:"2028-01-01",to:"2028-01-03"},
        palette,point=>"Inspect "+point.group,new AbortController().signal);
      render("share","shareBar",points,"day");
      render("ring","ring",values.map(p=>p.group==="Valley"?{...p,value:0}:p),"total");
    },theme);
    const share=page.locator("#share");
    const columns=share.locator(".stack-column");
    await expect(columns).toHaveCount(2);
    for(const [index,column] of (await columns.all()).entries()){
      if(index===0)await column.focus();
      else await columns.first().press("ArrowRight");
      await expect(column).toBeFocused();
      await page.keyboard.press("Enter");
      await page.keyboard.press("Tab");
      await expect(share.locator(".stack-choice").first()).toBeFocused();
      await expect(column).toHaveAttribute("aria-pressed","true");
      const thin=column.locator('[data-series="8"]');
      const box=await thin.boundingBox();
      expect(box.height).toBeGreaterThan(0);
      expect(box.height).toBeLessThan(1);
      expect(await thin.evaluate(el=>{
        const r=el.getBoundingClientRect();
        return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el.parentElement;
      })).toBe(true);
      await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
      await expect(column).toHaveAttribute("aria-pressed","true");
      await expect(share.locator("[role=status]")).toContainText("10 of 10");
      const choices=share.locator(".stack-choice");
      await expect(choices).toHaveCount(10);
      for(const [index,choice] of (await choices.all()).entries()){
        await choice.focus();
        const active=column.locator(".stack-segment:not([data-muted])");
        await expect(active).toHaveAttribute("data-series",String(index));
      }
      const valley=share.getByRole("button",{name:/Valley.*0.2217%/});
      await valley.tap();
      await expect(share.locator("output")).toContainText("Valley · 0.2217% · 1 orders Inspect Valley");
      await expect(thin).toHaveCSS("background-image",/repeating-linear-gradient/);
      await valley.press("Escape");
      await expect(share.locator("output")).toBeEmpty();
    }
    const ring=page.locator("#ring");
    await expect(ring).toContainText("9 of 10 categories drawn");
    await expect(ring.locator("pattern")).toHaveCount(5);
    await expect(ring.locator(".ring-choice")).toHaveCount(10);
    await ring.getByRole("button",{name:/Valley.*0 orders/}).tap();
    await expect(ring.locator("output")).toContainText("Valley · 0 orders · 0%");
    expect(await ring.locator(".ring-legend").evaluate(el=>el.scrollHeight-el.clientHeight)).toBeLessThanOrEqual(1);
    expect(await page.locator(".widget-body").evaluate(x=>x.scrollWidth-x.clientWidth)).toBeLessThanOrEqual(1);
  });
}

test("availability explains the cap and exposes precise observations",async({page})=>{
  await renderCharts(page,'<div id="availability"></div><div id="invalid"></div><div id="ratio"></div>');
  await page.evaluate(()=>{
    const render=(id,type,points,aggregation)=>window.chart.reportPlot(document.getElementById(id),
      {type},{aggregation},{points,interval:"day",precision:2,unit:"%",from:"2028-01-01",to:"2028-01-05"},
      ["#123456"],()=>"",new AbortController().signal);
    render("availability","availability",[
      {date:"2028-01-01",value:100},
      {date:"2028-01-02",value:99.99999,exactValue:"99.99999000000000001"},
      {date:"2028-01-03",value:0}],"avg");
    render("invalid","availability",[{date:"2028-01-01",value:100,exactValue:"100.00000000000000001"}],"avg");
    render("ratio","shareBar",[{date:"2028-01-01",group:"A",value:60},
      {date:"2028-01-01",group:"B",value:40}],"ratioOfSums");
  });
  const chart=page.locator("#availability");
  await expect(chart).toContainText("Capped at 6 nines");
  await expect(chart.locator("[data-perfect]")).toHaveCount(1);
  const buttons=chart.locator(".report-bars button");
  await expect(buttons).toHaveCount(4);
  await buttons.first().focus();
  await expect(chart.locator("output")).toContainText("100%");
  const precise=buttons.nth(1);
  await expect(precise).toHaveText(">99.9999%");
  for(const action of ["hover","focus","tap"]){
    await precise[action]();
    await expect(chart.locator("output")).toContainText("99.99999000000000001%");
  }
  await buttons.nth(2).focus();
  await expect(chart.locator("output")).toContainText("0%");
  await buttons.last().focus();
  await expect(chart.locator("output")).toContainText("No observations");
  await expect(page.locator("#invalid")).toContainText("cannot represent");
  await expect(page.locator("#ratio")).toContainText("grouped bars");
});

test("combined stacks mark repeated series colors and retain the selected period",async({page})=>{
  await renderCharts(page,'<div id="panel"></div>');
  await page.evaluate(()=>{
    const members=Array.from({length:6},(_,i)=>({id:i,tab:"Series "+i}));
    const data=members.map(()=>({unit:"orders",precision:0,interval:"day",
      from:"2028-01-01",to:"2028-01-03",points:[{date:"2028-01-01",value:5},{date:"2028-01-02",value:9}]}));
    const color=getComputedStyle(document.documentElement).getPropertyValue("--chart-bar").trim();
    window.chart.combine(document.getElementById("panel"),{mode:"stack"},members,data,()=>color,
      new AbortController().signal);
  });
  const first=page.locator(".stack-column").first();
  await first.press("Enter");
  await page.keyboard.press("Tab");
  await expect(page.locator(".stack-choice").first()).toBeFocused();
  await expect(page.locator(".stack-choice").first()).toContainText("5 orders");
  await expect(first.locator('[data-series="5"]')).toHaveCSS("background-image",/repeating-linear-gradient/);
  await expect(page.locator(".stack-choice").last().locator("i")).toHaveCSS("background-image",/repeating-linear-gradient/);
});

test("old independent rate publications open as grouped bars with their original data",async({page})=>{
  await renderCharts(page,'<div class="widget-body" id="legacy" style="flex:none;height:460px"></div>');
  await page.evaluate(async()=>{
    const signal=new AbortController().signal;
    const widget={type:"shareBar",title:"Success rate",id:"rates",groupBy:"region",metricVersion:1,interval:"day"};
    const metric={id:"m",version:1,aggregation:"ratioOfSums",schema:{fields:[]},dimensions:["region"]};
    const period={from:"2028-01-01",to:"2028-01-02"};
    const points=[{group:"North",value:60,rate:{numerator:3,denominator:5}},
      {group:"South",value:40,rate:{numerator:40,denominator:100}}].map(p=>({...p,date:period.from}));
    const data={...period,points,unit:"%",precision:0,version:1,interval:"day",timeZone:"UTC"};
    await window.chart.fill(document.getElementById("legacy"),widget,metric,
      {project:{role:"viewer"},page:"overview",signal,me:{}},period,null,1,signal,()=>{},[metric],
      Promise.resolve({rates:data}));
  });
  const result=page.locator("#legacy");
  await expect(result).toContainText("Showing grouped bars");
  await expect(result.locator(".stack-column")).toHaveCount(0);
  await expect(result.locator(".bar-key")).toHaveCount(2);
  await result.locator("summary").click();
  await expect(result.locator("tbody")).toContainText("60");
  await expect(result.locator("tbody")).toContainText("40");
});
