import test from "node:test";
import assert from "node:assert/strict";
import { verifyInstallation } from "../../build/check-installation.mjs";
import { versionTag } from "../version.mjs";

test("installation smoke checks trust, callback and advertised resource identity",async()=>{
  const base="https://portal.example.invalid", issuer="https://identity.example.invalid";
  const prefix=base+"/.well-known/oauth-protected-resource/";
  const read=async url=>{
    if(url.endsWith("/version"))return Response.json({tag:versionTag});
    if(url.endsWith("/health/ready"))return new Response();
    if(url.startsWith(prefix))return Response.json({
      resource:base+"/"+url.slice(prefix.length), authorization_servers:[issuer],
    });
    if(url.endsWith("/me")) return new Response(null,{status:401,headers:{"www-authenticate":"Bearer "+prefix+"api"}});
    return new Response(null,{status:302,headers:{
      location:issuer+"/authorize?code_challenge_method=S256&redirect_uri="+base+"/signin-oidc",
      "set-cookie":"sample=x; Secure; HttpOnly",
    }});
  };
  await verifyInstallation(base,issuer,read);
  await assert.rejects(verifyInstallation(base,issuer,async url=>url===prefix+"mcp/author"?
    new Response(null,{status:404}):read(url)));
  await assert.rejects(verifyInstallation(base,"https://other.example.invalid",read));
  await assert.rejects(verifyInstallation("http://insecure.example.invalid",issuer,read));
  await assert.rejects(verifyInstallation(base,issuer,async(url)=>url.endsWith("/login")?
    new Response(null,{status:302,headers:{location:issuer+"/authorize?redirect_uri="+base+"/other"}}):read(url)));
});
