import { dirname, resolve } from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import {protectTestRun} from "./test-activity.mjs";
const docker = (...args) =>
  execFileSync("docker", args, { encoding: "utf8" }).trim();
// Keep both loopback ports bound while Docker chooses its own host mapping. Releasing
// them before database startup lets simultaneous fixtures take each other's ports.
async function reservePort(forward) {
  const server = createServer(socket=>socket.destroy()).listen(forward ? Number(new URL(forward).port) : 0, "127.0.0.1");
  await once(server, "listening");
  return {
    url: "http://127.0.0.1:" + server.address().port,
    release() { if (server.listening) server.close(); },
  };
}
export async function isolated(run, prepare, forwards = {}) {
  protectTestRun();
  const portal = await reservePort(forwards.portal);
  let identity;
  try {
    identity = await reservePort(forwards.issuer);
    return await launchFixture(run, prepare, forwards, portal, identity);
  } finally {
    portal.release();
    identity?.release();
  }
}

async function launchFixture(run, prepare, forwards, portal, identity) {
  const origin = portal.url, issuer = identity.url;
  const children = [];
  return withDatabase(issuer,async ({container,port,sql})=>{
    try {
      const env = {
        ...process.env,
        ASPNETCORE_URLS: origin,
        ASPNETCORE_ENVIRONMENT: "Development",
        Identity__Owner: "owner",
        Logging__LogLevel__Default: "Error",
        Identity__Origin: origin,
        Identity__Issuer: issuer,
        Database__Connection:
          "Host=127.0.0.1;Port=" + port + ";Username=postgres;Database=postgres",
      };
      const start = (cmd, args, cwd) => {
        const child = spawn(cmd, args, {
          env,
          cwd,
          stdio: "inherit",
          windowsHide: true,
        });
        children.push(child);
        return child;
      };
      identity.release();
      start(process.execPath, ["build/identity.mjs"]);
      const dll = resolve(process.env.HARBOR_DLL ??
        "src/MetricHarbor/bin/Debug/net10.0/MetricHarbor.dll");
      const cwd = process.env.HARBOR_DLL ? dirname(dll) : undefined;
      if (prepare) await prepare({ sql, container, dll, env, releasePortal: portal.release });
      execFileSync("dotnet", [dll, "migrate"], { env, cwd, stdio: "inherit" });
      async function launch(demo = false, candidate = dll) {
        env.Identity__Demo = String(demo);
        env.ASPNETCORE_ENVIRONMENT = demo ? "Production" : "Development";
        const child = start("dotnet", [candidate], candidate === dll ? cwd : dirname(candidate));
        for (let n = 0; n < 120 && child.exitCode === null; n++) {
          try {
            if ((await fetch(origin + "/health/ready")).ok && child.exitCode === null) return child;
          } catch {}
          await new Promise((resolve) => setTimeout(resolve, 150));
        }
        throw Error("Host did not become ready");
      }
      portal.release();
      let host = await launch();
      const stop = async () => {
        if (host.exitCode !== null || host.signalCode !== null) return;
        const exited = once(host, "exit");
        host.kill();
        await exited;
      };
      const restart = async (demo, candidate) => {
        await stop();
        host = await launch(demo, candidate);
        return host.pid;
      };
      const token = async (sub, resource = "api") =>
        (
          await (
            await fetch(
              issuer + "/fixture?" + new URLSearchParams({ sub, resource }),
              { method: "POST", headers: { connection: "close" } },
            )
          ).json()
        ).access_token;
      await run({ origin, issuer, token, restart, sql, container, env, dll, stop, pid:host.pid });
    } finally {
      for (const child of children) if (child.exitCode === null) child.kill();
    }
  },forwards.statistics);
}

export async function withDatabase(issuer,run,statistics=false){
  const id = "mh-" + randomUUID();
  let container;
  try {
    container = docker(
      "run",
      "--rm",
      "--name",
      id,
      "-d",
      "-e",
      "POSTGRES_HOST_AUTH_METHOD=trust",
      "-p",
      "127.0.0.1::5432",
      "postgres:17-alpine",
      ...(statistics?["-c","shared_preload_libraries=pg_stat_statements","-c","track_io_timing=on"]:[]),
    );
    const port = docker("port", container, "5432/tcp").split(":").at(-1);
    for (let n = 0; n < 100; n++) {
      try {
        if (
          docker(
            "exec",
            container,
            "pg_isready",
            "-h",
            "127.0.0.1",
            "-U",
            "postgres",
          ).includes("accepting connections")
        )
          break;
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    const sql = (input) =>
      execFileSync(
        "docker",
        [
          "exec",
          "-i",
          "-e",
          "PGOPTIONS=-c metricharbor.demo_issuer=" + issuer,
          container,
          "psql",
          "-XqAt",
          "-v",
          "ON_ERROR_STOP=1",
          "-U",
          "postgres",
        ],
        { input, encoding: "utf8", stdio: "pipe" },
      ).trim();
    await run({container,port,sql});
  } finally {
    if (container) docker("rm", "-fv", container);
  }
}
