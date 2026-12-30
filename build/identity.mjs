// Isolated development issuer. Never include this process in production.
import { createServer as http } from "node:http";
import { createServer as https } from "node:https";
import { readFileSync } from "node:fs";
const createServer = (callback) =>
  process.env.FIXTURE_TLS
    ? https(
        {
          cert: readFileSync("/tls/tls.crt"),
          key: readFileSync("/tls/tls.key"),
        },
        callback,
      )
    : http(callback);
import { randomUUID, createHash } from "node:crypto";
import { SignJWT, generateKeyPair, exportJWK } from "jose";
const { privateKey, publicKey } = await generateKeyPair("RS256");
const issuer = process.env.Identity__Issuer ?? "http://localhost:5090";
const origin = process.env.Identity__Origin ?? "http://localhost:5080";
const redirect = origin + "/signin-oidc";
const keys = [
  { ...(await exportJWK(publicKey)), kid: "local", alg: "RS256", use: "sig" },
];
const codes = new Map();
const accounts = ["owner", "editor", "reader", "operator"];
if(!process.env.CONTAINER && process.env.HARBOR_DISTINCT==="1" && process.env.HARBOR_PROBE)
  accounts.push(...Array.from({length:process.env.HARBOR_PROBE==="usage"?25:10},(_,i)=>"reader-"+i));
const sign = (sub, aud, claims) =>
  new SignJWT(claims)
    .setIssuer(issuer)
    .setSubject(sub)
    .setAudience(aud)
    .setIssuedAt()
    .setExpirationTime("10m")
    .setProtectedHeader({ alg: "RS256", kid: "local" })
    .sign(privateKey);
createServer(async (req, res) => {
  const { pathname, searchParams: q } = new URL(req.url, issuer);
  const json = (value) => {
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify(value));
  };
  const fail = () => {
    res.writeHead(400);
    res.end("Invalid request");
  };
  if (
    pathname === "/.well-known/openid-configuration" ||
    pathname === "/.well-known/oauth-authorization-server"
  )
    return json({
      issuer,
      jwks_uri: issuer + "/keys",
      authorization_endpoint: issuer + "/authorize",
      token_endpoint: issuer + "/token",
      response_types_supported: ["code"],
      subject_types_supported: ["public"],
      id_token_signing_alg_values_supported: ["RS256"],
      code_challenge_methods_supported: ["S256"],
    });
  if (pathname === "/keys") return json({ keys });
  if (
    pathname === "/authorize" &&
    q.get("redirect_uri") === redirect &&
    q.get("client_id") === "harbor" &&
    q.get("code_challenge_method") === "S256"
  ) {
    if (!accounts.includes(q.get("as"))) {
      res.setHeader("content-type", "text/html");
      const links = accounts.map((a) => {
        q.set("as", a);
        return '<p><a href="?' + q.toString() + '">' + a + "</a></p>";
      });
      return res.end(
        '<meta name="viewport" content="width=device-width"><main style="font:18px system-ui;max-width:28rem;margin:10vh auto"><b>MetricHarbor</b><h1>Local sign in</h1>Choose a synthetic account.' +
          links.join("") +
          "</main>",
      );
    }
    const code = randomUUID();
    codes.set(code, q);
    setTimeout(() => codes.delete(code), 60000).unref();
    res.writeHead(302, {
      location:
        redirect + "?" + new URLSearchParams({ code, state: q.get("state") }),
    });
    return res.end();
  }
  if (pathname === "/token" && req.method === "POST") {
    let data = "";
    for await (const chunk of req) {
      data += chunk;
      if (data.length > 16000) return fail();
    }
    const form = new URLSearchParams(data),
      code = form.get("code"),
      auth = codes.get(code);
    codes.delete(code);
    if (
      !auth ||
      form.get("redirect_uri") !== redirect ||
      createHash("sha256")
        .update(form.get("code_verifier") ?? "")
        .digest("base64url") !== auth.get("code_challenge")
    )
      return fail();
    const sub = auth.get("as");
    return json({
      token_type: "Bearer",
      expires_in: 600,
      access_token: await sign(sub, origin + "/api", { name: sub }),
      id_token: await sign(sub, "harbor", {
        name: sub,
        nonce: auth.get("nonce"),
      }),
    });
  }
  // Development equivalent of issuing credentials to a synthetic subject.
  if (pathname === "/fixture" && req.method === "POST" && !req.headers.origin) {
    const sub = q.get("sub"),
      resource = q.get("resource") ?? "api";
    if (!["api", "mcp/admin", "mcp/client", "mcp/author"].includes(resource) || !sub)
      return fail();
    return json({
      access_token: await sign(sub, origin + "/" + resource, {
        name: sub,
        kind: accounts.includes(sub) ? "user" : "service",
      }),
    });
  }
  fail();
}).listen(
  Number(new URL(issuer).port),
  process.env.CONTAINER ? "0.0.0.0" : "127.0.0.1",
);
