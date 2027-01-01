import {test,expect} from "@playwright/test";
import {readFileSync} from "node:fs";
import {isolated} from "../../build/isolated.mjs";
import {versionTag} from "../version.mjs";

test("single timelines keep exact readings and defer the group renderer on a deep link",async({page},info)=>{
  await isolated(async({origin,sql})=>{
    const seed=readFileSync("src/Persistence/Demo/setup.sql","utf8");
    sql(seed.replace("'day', p.dimension, true","'day', null, true")
      .replace("(5, p.label || ' by ' || p.dimension,","(5, 'Daily volume',")
      .replace("'total', p.dimension, false","'day', null, false"));
    const errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    const link=name=>page.getByRole("link",{name,exact:true});
    await page.goto(origin);
    await link("Sign in").click();
    await link("owner").click();
    await link("Online Store").click();
    await link("Sales overview").click();
    const timelines=page.locator(".plot .timeline");
    await expect(timelines).toHaveCount(2);
    const requests=[];
    page.on("request",r=>requests.push(r.url()));
    const version=Promise.withResolvers();
    await page.route("**/version",async route=>{
      await version.promise;
      await route.fulfill({json:{tag:"v0.0.0-test"}});
    });
    await page.reload();
    try {
      await expect(timelines).toHaveCount(2);
      await expect.poll(()=>page.evaluate(()=>performance.getEntriesByName("harbor-plots").length)).toBe(1);
      const paths=requests.map(url=>new URL(url).pathname);
      expect(new URL(page.url()).pathname).toBe("/online-store/sales-overview");
      const directory=requests.map(url=>new URL(url)).filter(u=>u.pathname==="/api/v1/projects");
      expect(directory.map(u=>u.searchParams.get("slug"))).toEqual(["online-store"]);
      expect(paths).not.toContain("/workspace.js");
    } finally {
      version.resolve();
    }
    await expect(page.locator("footer")).toContainText(versionTag);
    expect(requests.filter(r=>new URL(r).pathname==="/version")).toHaveLength(0);
    expect(requests.filter(r=>r.includes("/series?"))).toHaveLength(1);
    expect(requests.filter(r=>r.includes("/designer-grid.js"))).toHaveLength(0);
    expect(requests.filter(r=>r.includes("/chart-engine.js"))).toHaveLength(0);
    for(const [width,theme] of [[1440,"light"],[390,"dark"]]){
      if(theme==="dark")await page.getByRole("button",{name:"Toggle theme"}).click();
      await page.setViewportSize({width,height:900});
      for(const chart of await page.locator(".plot").all()){
        const cursor=chart.locator(".timeline-guide");
        const output=chart.locator("..").locator(".chart-reading");
        await chart.hover();
        await expect(output).toBeVisible();
        await chart.press("Home");
        await expect(output).toContainText("2028-02-16");
        await expect(cursor).toHaveAttribute("visibility","visible");
        await chart.press("End");
        await expect(output).toContainText("2028-02-29");
        await expect(output).toContainText("25 orders");
        await chart.press("Escape");
        await expect(output).toBeHidden();
        await expect(cursor).toHaveAttribute("visibility","hidden");
        const visibleMarkers=()=>cursor.locator(".timeline-marker").evaluateAll(nodes=>
          nodes.filter(node=>getComputedStyle(node).visibility==="visible").length);
        await expect.poll(visibleMarkers).toBe(0);
        await chart.press("End");
        await expect.poll(visibleMarkers).toBeGreaterThan(0);
        await chart.blur();
        await expect.poll(visibleMarkers).toBe(0);
      }
      await expect.poll(()=>timelines.evaluateAll(nodes=>nodes.every(node=>{
        const area=node.getBoundingClientRect();
        const labels=[...node.querySelectorAll("text")].map(label=>label.getBoundingClientRect());
        return labels.every((rect,i)=>rect.left>=area.left-1&&rect.right<=area.right+1&&
          rect.top>=area.top-1&&rect.bottom<=area.bottom+1&&labels.slice(i+1).every(other=>
            Math.min(rect.right,other.right)-Math.max(rect.left,other.left)<=1||
            Math.min(rect.bottom,other.bottom)-Math.max(rect.top,other.top)<=1));
      }))).toBe(true);
      await page.screenshot({path:info.outputPath(theme+".png"),fullPage:true});
    }
    await page.getByRole("button",{name:"Regions",exact:true}).click();
    await expect(page.locator(".plot svg:not(.timeline)").first()).toBeVisible();
    expect(requests.filter(r=>r.includes("/chart-engine.js"))).toHaveLength(1);
    expect(errors).toEqual([]);
  });
});
