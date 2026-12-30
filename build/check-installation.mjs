// Read-only smoke test. Use a configured installation after deployment and before accepting traffic.
import assert from "node:assert/strict";
import { versionTag } from "../tests/version.mjs";

export async function verifyInstallation(origin,issuer,read=fetch) {
  const base = new URL(origin);
  const provider = new URL(issuer);
  for(const url of [base,provider]){
    assert.equal(url.protocol,"https:");
    assert.ok(!url.username && !url.password && !url.search && !url.hash);
  }
  assert.equal(base.origin,origin);
  const get = async (path,status=200)=>{
    const response = await read(origin+path,{redirect:"manual",signal:AbortSignal.timeout(15000)});
    assert.equal(response.status,status,path);
    return response;
  };
  await get("/health/ready");
  assert.equal((await (await get("/version")).json()).tag,versionTag);
  for(const resource of ["api","mcp/client","mcp/admin","mcp/author"]){
    const metadata = await (await get("/.well-known/oauth-protected-resource/"+resource)).json();
    assert.equal(metadata.resource,origin+"/"+resource);
    assert.deepEqual(metadata.authorization_servers,[issuer]);
  }
  const who = await get("/api/v1/me",401);
  assert.ok(who.headers.get("www-authenticate")?.includes(origin+"/.well-known/oauth-protected-resource/api"));
  const login = await get("/login",302);
  const redirect = new URL(login.headers.get("location"));
  assert.equal(redirect.origin,provider.origin);
  assert.equal(redirect.searchParams.get("redirect_uri"),origin+"/signin-oidc");
  assert.equal(redirect.searchParams.get("code_challenge_method"),"S256");
  assert.ok(login.headers.getSetCookie().some(c=>/; secure/i.test(c)&&/; httponly/i.test(c)));
}

if (process.argv[1]?.endsWith("check-installation.mjs")){
  assert.notEqual(process.env.NODE_TLS_REJECT_UNAUTHORIZED,"0");
  await verifyInstallation(process.env.HARBOR_ORIGIN,process.env.HARBOR_ISSUER);
  console.log("Verified HTTPS, version, readiness, identity metadata and login redirect");
}
