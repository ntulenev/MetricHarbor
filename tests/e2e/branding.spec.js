import {expect,test} from "@playwright/test";
import {readFileSync} from "node:fs";
import {isolated} from "../../build/isolated.mjs";
import {versionTag} from "../version.mjs";

test("company logo follows the installation across sign-in, themes and the navigation drawer",async({page})=>{
  const company="My Company";
  await isolated(async({origin,sql,env,restart})=>{
    sql(readFileSync("src/Persistence/Demo/setup.sql","utf8"));
    const logo=page.locator(".brand");
    const name=logo.locator("bdi");
    const button=label=>page.getByRole("button",{name:label,exact:true});
    const link=label=>page.getByRole("link",{name:label,exact:true});
    const versions=[];
    page.on("request",r=>{if(new URL(r.url()).pathname==="/version")versions.push(r.url())});
    async function checkLogo(){
      await expect(name).toHaveText(company);
      await expect(logo.getByText("Metric Harbour",{exact:true})).toBeVisible();
      expect(await name.evaluate(el=>{
        const caption=el.nextElementSibling;
        return el.getBoundingClientRect().bottom<=caption.getBoundingClientRect().top&&
          parseFloat(getComputedStyle(el).fontSize)>parseFloat(getComputedStyle(caption).fontSize)&&
          el.scrollWidth<=el.clientWidth&&caption.scrollWidth<=caption.clientWidth&&
          document.documentElement.scrollWidth<=innerWidth;
      })).toBe(true);
    }
    await page.goto(origin);
    await checkLogo();
    await expect(page.locator(".welcome")).toContainText(versionTag);
    await page.setViewportSize({width:320,height:740});
    await button("Toggle theme").click();
    await checkLogo();
    expect(versions).toHaveLength(1);
    await link("Sign in").click();
    await link("owner").click();
    await button("Menu").click();
    await checkLogo();
    await page.setViewportSize({width:1280,height:800});
    await link("Online Store").click();
    await checkLogo();
    await expect(page.locator("footer")).toContainText(versionTag);
    expect(versions).toHaveLength(1);

    const longName="North Coast & Islands <b>Survey</b> Office";
    env.Branding__CompanyName=longName;
    await page.context().clearCookies();
    await restart(false);
    await page.goto(origin);
    await expect(name).toHaveText(longName);
    await expect(name).toHaveAttribute("title",longName);
    await expect(name.locator("*")).toHaveCount(0);
    await link("Sign in").click();
    await link("owner").click();
    await expect(page.locator("aside .brand bdi")).toHaveText(longName);
    expect(await logo.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);

    env.Branding__CompanyName="   ";
    await page.context().clearCookies();
    await restart(false);
    await page.goto(origin);
    await expect(page.locator(".welcome")).toContainText(versionTag);
    await expect(logo).toHaveText("MetricHarbor");
    await expect(name).toHaveCount(0);
  },async({env})=>{env.Branding__CompanyName="  "+company+"  "});
});
