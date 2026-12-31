import assert from "node:assert/strict";
import {cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from "node:fs";
import {join, resolve} from "node:path";

// Scope the framework's key store to this fixture, including on Windows.
// Never copy the operator's profile or inherit notification destinations.
export function prepareInstallation(env,dir){
  env.HOME=resolve(dir,"primary");
  mkdirSync(env.HOME);
  env.WEBSITE_INSTANCE_ID="rehearsal";
  env.Identity__AllowPublicViewing="true";
  for(const key of Object.keys(env))if(/^Notifications__/i.test(key))delete env[key];
}

export function saveInstallation(env,dir){
  const settings={};
  for(const name of ["Origin","Issuer","Owner","AllowPublicViewing","Demo"]){
    const key="Identity__"+name;
    assert.ok(env[key]);
    settings[key]=env[key];
  }
  writeFileSync(join(dir,"settings.json"),JSON.stringify(settings));
  const ring=[join("ASP.NET","DataProtection-Keys"),join(".aspnet","DataProtection-Keys")]
    .find(folder=>existsSync(join(env.HOME,folder)));
  assert.ok(ring,"No isolated key ring. Refusing to copy user profile keys.");
  const backup=join(dir,"backup",ring);
  cpSync(join(env.HOME,ring),backup,{recursive:true});
  assert.ok(readdirSync(backup).some(name=>/^key-.*\.xml$/.test(name)));
  return ()=>{
    env.HOME=resolve(dir,"recovered");
    cpSync(backup,join(env.HOME,ring),{recursive:true});
    const recovered=JSON.parse(readFileSync(join(dir,"settings.json"),"utf8"));
    assert.deepEqual(recovered,settings);
    Object.assign(env,recovered,{Identity__AllowPublicViewing:"false"});
  };
}

export async function beginReader(browser,origin){
  const page=await browser.newPage();
  await page.goto(origin+"/login");
  const reader=page.getByRole("link",{name:"reader",exact:true});
  await reader.waitFor();
  // Completing this challenge after a restart requires the original protection key.
  return async(query,expected,readerId)=>{
    await reader.click();
    await page.waitForURL(origin+"/");
    const api=async path=>{
      const response=await page.request.get(origin+"/api/v1"+path);
      assert.equal(response.status(),200,path);
      return response.json();
    };
    assert.equal((await api("/me")).account.id,readerId);
    const result=await api("/projects"+query);
    assert.equal(result.points[0].exactValue,expected);
    return page;
  };
}

export async function verifyIssuer(origin,issuer){
  const metadata=await fetch(origin+"/.well-known/oauth-protected-resource/mcp/client");
  assert.ok(metadata.ok);
  const info=await metadata.json();
  assert.equal(info.resource,origin+"/mcp/client");
  assert.deepEqual(info.authorization_servers,[issuer]);
}
