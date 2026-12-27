import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  readFileSync,
  mkdtempSync,
  rmSync,
  openSync,
  closeSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { versionTag } from "../tests/version.mjs";

const scratch = mkdtempSync(join(tmpdir(), "mh-kind-"));
const name = "mh-" + randomUUID().slice(0, 8);
const chart = "deploy/helm/metricharbor";
const portal = "metricharbor:" + versionTag.slice(1);
const issuer = "metricharbor-fixture:" + versionTag.slice(1);
const config = join(scratch, "config");
const env = { ...process.env, KUBECONFIG: config };
const execute = (exe, args, input) =>
  execFileSync(exe, args, {
    encoding: "utf8",
    input,
    env,
    windowsHide: true,
    timeout: 600000,
  }).trim();
const kubectl = (...args) =>
  execute("kubectl", ["--context", "kind-" + name, ...args]);
const helm = (...args) => execute("helm", args);
const docker = (...args) => execute("docker", args);
const apply = (spec) =>
  execute(
    "kubectl",
    ["--context", "kind-" + name, "apply", "-f", "-"],
    JSON.stringify(spec),
  );
const secret = (name, stringData) =>
  apply({ apiVersion: "v1", kind: "Secret", metadata: { name }, stringData });
const run = (name, image, port, variables, tls = false) => {
  apply({
    apiVersion: "v1",
    kind: "Pod",
    metadata: { name, labels: { fixture: name } },
    spec: {
      automountServiceAccountToken: false,
      containers: [
        {
          name,
          image,
          imagePullPolicy: "Never",
          env: Object.entries(variables).map(([name, value]) => ({
            name,
            value,
          })),
          volumeMounts: tls
            ? [{ name: "tls", mountPath: "/tls", readOnly: true }]
            : [],
        },
      ],
      volumes: tls
        ? [{ name: "tls", secret: { secretName: "metricharbor-tls" } }]
        : [],
    },
  });
  apply({
    apiVersion: "v1",
    kind: "Service",
    metadata: { name },
    spec: { selector: { fixture: name }, ports: [{ port }] },
  });
  kubectl("wait", "--for=condition=Ready", "pod/" + name, "--timeout=180s");
};
const sql = (input, db = "postgres", user = "postgres") =>
  execute(
    "kubectl",
    [
      "--context",
      "kind-" + name,
      "exec",
      "-i",
      "database",
      "--",
      "psql",
      "-XqAt",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      user,
      "-d",
      db,
    ],
    input,
  );
const forwards = [];
async function stopForward(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  await new Promise((resolve) => {
    child.once("close", resolve);
    child.kill();
  });
}
const forward = async (target, map) => {
  const child = spawn(
    process.env.KUBECTL || "kubectl",
    ["--context", "kind-" + name, "port-forward", target, map],
    { env, windowsHide: true },
  );
  forwards.push(child);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(Error("Port forward timeout")),
      30000,
    );
    child.once("exit", () => {
      clearTimeout(timer);
      reject(Error("Port forward failed"));
    });
    child.stdout.on("data", (chunk) => {
      if (chunk.toString().includes("Forwarding from")) {
        clearTimeout(timer);
        resolve();
      }
    });
    child.stderr.on("data", (chunk) =>
      console.error(chunk.toString().slice(0, 180)),
    );
  });
  return child;
};
const openssl = (...args) => execute(process.env.OPENSSL || "openssl", args);
const origin = "https://localhost:15443";
const authority = "https://idp:15444";
const flags = [
  "--set-string",
  "identity.origin=" + origin,
  "--set-string",
  "identity.issuer=" + authority,
  "--set",
  "caSecret=issuer-ca",
  "--set-string",
  "image.tag=" + versionTag.slice(1),
  "--wait",
  "--timeout",
  "6m",
];
const began = Date.now();
let browser,
  created = false;
try {
  helm("lint", chart);
  helm("template", "portal", chart, "--set", "ingress.enabled=true");
  const key = join(scratch, "test.key"),
    crt = join(scratch, "test.crt");
  openssl(
    "req",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-x509",
    "-days",
    "2",
    "-keyout",
    key,
    "-out",
    crt,
    "-subj",
    "/CN=localhost",
    "-addext",
    "subjectAltName=DNS:localhost,DNS:idp,DNS:portal,IP:127.0.0.1",
  );
  console.log("Using disposable cluster", name);
  execute("kind", [
    "create",
    "cluster",
    "--name",
    name,
    "--kubeconfig",
    config,
    "--image",
    "kindest/node:v1.34.0",
    "--wait",
    "180s",
  ]);
  created = true;
  const images = [portal, issuer, "postgres:17-alpine", "busybox:1.37.0"];
  console.log("Loading local images", images);
  const archive = join(scratch, "images.tar");
  const platform = docker(
    "image",
    "inspect",
    portal,
    "--format",
    "{{.Os}}/{{.Architecture}}",
  );
  docker(
    "image",
    "save",
    "--platform",
    platform,
    "--output",
    archive,
    ...images,
  );
  const source = openSync(archive, "r");
  try {
    execFileSync(
      "docker",
      [
        "exec",
        "-i",
        name + "-control-plane",
        "ctr",
        "--namespace=k8s.io",
        "images",
        "import",
        "--platform",
        platform,
        "-",
      ],
      {
        stdio: [source, "ignore", "inherit"],
        windowsHide: true,
        env,
        timeout: 300000,
      },
    );
  } finally {
    closeSync(source);
  }
  console.log("Images available");
  const admin = randomUUID(),
    runtime = randomUUID();
  const connection = (user, pwd) =>
    "Host=database;Database=postgres;Username=" + user + ";Password=" + pwd;
  secret("metricharbor-runtime", {
    owner: "owner",
    connection: connection("portal", runtime),
    clientSecret: randomUUID(),
  });
  secret("metricharbor-migrator", {
    connection: connection("postgres", admin),
  });
  secret("metricharbor-tls", {
    "tls.crt": readFileSync(crt, "utf8"),
    "tls.key": readFileSync(key, "utf8"),
  });
  secret("issuer-ca", { "ca.crt": readFileSync(crt, "utf8") });
  run("database", "postgres:17-alpine", 5432, { POSTGRES_PASSWORD: admin });
  for (let n = 0; n < 40; n++) {
    try {
      if (
        kubectl(
          "exec",
          "database",
          "--",
          "pg_isready",
          "-U",
          "postgres",
          "-h",
          "127.0.0.1",
        ).includes("accepting connections")
      )
        break;
    } catch {}
    await sleep(1000);
  }
  sql(
    readFileSync("build/local.sql", "utf8") +
      "\nalter role portal password '" +
      runtime +
      "';",
  );
  run(
    "idp",
    issuer,
    15444,
    { Identity__Origin: origin, Identity__Issuer: authority, FIXTURE_TLS: "1" },
    true,
  );
  helm("install", "portal", chart, ...flags);
  console.log(helm("test", "portal", "--timeout", "90s"));
  assert.equal(
    sql("select count(*) from users; select count(*) from projects;"),
    "0\n0",
  );
  assert.equal(
    sql(
      "select has_schema_privilege('portal','public','create') or has_table_privilege('portal','audit_entries','update,delete,truncate') or has_table_privilege('portal','schema_history','update,delete,insert')",
    ),
    "f",
  );
  await forward("service/idp", "15444:15444");
  let tunnel = await forward("service/portal", "15443:443");
  browser = await chromium.launch({
    args: ["--host-resolver-rules=MAP idp 127.0.0.1", "--no-proxy-server"],
  });
  const page = await browser.newPage({ ignoreHTTPSErrors: true });
  page.setDefaultTimeout(60000);
  const login = async () => {
    await page.goto(origin);
    await page.getByRole("link", { name: "Sign in" }).click();
    await page.getByRole("link", { name: "owner", exact: true }).click();
    await page.getByRole("link", { name: "New project" }).waitFor();
    assert.equal(
      (await (await page.request.get(origin + "/version")).json()).tag,
      versionTag,
    );
  };
  await login();
  console.log("Production HTTPS sign-in passed");
  const identity = await (
    await page.request.get(
      origin + "/.well-known/oauth-protected-resource/mcp/client",
    )
  ).json();
  assert.equal(identity.resource, origin + "/mcp/client");
  assert.deepEqual(identity.authorization_servers, [authority]);
  assert.equal(sql("select count(*) from users where portal"), "1");
  const keys = () =>
    kubectl(
      "exec",
      "deployment/portal",
      "--",
      "ls",
      "/home/app/.aspnet/DataProtection-Keys",
    );
  const first = keys();
  assert.ok(first.includes(".xml"));
  const changed = Date.now();
  await stopForward(tunnel);
  helm(
    "upgrade",
    "portal",
    chart,
    ...flags,
    "--set",
    "identity.allowPublicViewing=true",
  );
  kubectl("rollout", "status", "deployment/portal", "--timeout=240s");
  tunnel = await forward("service/portal", "15443:443");
  assert.equal((await page.request.get(origin + "/api/v1/me")).status(), 401);
  assert.equal(keys(), first);
  await login();
  console.log("Upgrade and fresh sign-in (ms)", Date.now() - changed);
  const rollback = Date.now();
  await stopForward(tunnel);
  helm("rollback", "portal", "1", "--wait", "--timeout", "240s");
  await forward("service/portal", "15443:443");
  await login();
  assert.equal(
    (await (await page.request.get(origin + "/api/v1/me")).json())
      .sharingAllowed,
    false,
  );
  console.log("Rollback and fresh sign-in (ms)", Date.now() - rollback);
  console.log(
    "Validated",
    versionTag,
    docker("image", "inspect", portal, "--format", "{{.Id}}"),
    Date.now() - began,
    "ms",
  );
} catch (error) {
  if (created) {
    try {
      console.log(kubectl("get", "pods", "-o", "wide"));
    } catch {}
    for (const pod of ["job/portal-migrate", "deployment/portal", "idp"]) {
      try {
        console.log(
          kubectl("logs", pod, "--tail=12").replace(
            /(password|token|secret|code)=[^ &]*/gi,
            "[redacted]",
          ),
        );
      } catch {}
    }
  }
  throw error;
} finally {
  await browser?.close();
  await Promise.all(forwards.map(stopForward));
  if (created)
    execute("kind", [
      "delete",
      "cluster",
      "--name",
      name,
      "--kubeconfig",
      config,
    ]);
  rmSync(scratch, { recursive: true, force: true });
}
