import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { mkdtemp, rm, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { once } from "node:events";
import { createServer } from "node:net";
const listener = createServer().listen(0, "127.0.0.1");
await once(listener, "listening");
const address = listener.address();
assert.ok(address && typeof address === "object");
const port = address.port;
await new Promise<void>((done) => listener.close(() => done()));
const url = "http://127.0.0.1:" + port;
await mkdir(".local", { recursive: true });
const dir = await mkdtemp(resolve(".local", "release-"));
const opts = {
  ...process.env,
  PORT: String(port),
  BIND_HOST: "127.0.0.1",
  INTERNAL_ORIGIN: url,
  APP_ORIGIN: url,
  NODE_ENV: "production",
  DATABASE_URL: "",
  PGDATA_GENIE: resolve(dir, "database"),
  GEMINI_API_KEY: "",
};
const run = async () => {
  const child = spawn(
    process.execPath,
    ["--import", "tsx", "server/index.ts"],
    { env: opts, stdio: ["ignore", "pipe", "pipe"] },
  );
  const logs: string[] = [];
  child.stderr.on("data", (v) => logs.push(String(v).slice(-260)));
  try {
    for (let i = 0; i < 120; i++) {
      if (child.exitCode !== null)
        throw Error("Start failed " + logs.join("").slice(-420));
      const ok = await fetch(url + "/readyz", {
        signal: AbortSignal.timeout(1800),
      }).catch(() => undefined);
      if (ok?.ok) return child;
      await delay(250);
    }
    throw Error("Readiness failed " + logs.join("").slice(-400));
  } catch (e) {
    child.kill();
    throw e;
  }
};
async function stop(child: Awaited<ReturnType<typeof run>>) {
  if (child.exitCode !== null) return;
  const ended = once(child, "exit");
  child.kill();
  await ended;
}
let child = await run();
try {
  const root = await fetch(url);
  const html = await root.text();
  assert.match(html, /\/assets\/.+\.js/);
  assert.equal((await fetch(url + "/.env")).status, 404);
  const forbidden = await fetch(url + "/api/guest", {
    method: "POST",
    headers: {
      Origin: "https://other.example",
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  assert.equal(forbidden.status, 403);
  process.env.EVAL_BASE_URL = url;
  await import("./smoke.ts");
  const response = await fetch(url + "/api/eval/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ diet: "veg", allergens: [], city: "Bengaluru" }),
  });
  assert.equal(response.status, 200);
  const headers = {
    Authorization: "Bearer " + (await response.json()).token,
    "Content-Type": "application/json",
  };
  const added = await fetch(url + "/api/tools/add_to_cart", {
    method: "POST",
    headers,
    body: JSON.stringify({ dish_id: "D0001" }),
  });
  assert.equal(added.status, 200);
  await stop(child);
  child = await run();
  const cart = await (await fetch(url + "/api/cart", { headers })).json();
  assert.equal(cart.items[0].id, "D0001");
  console.log(
    "Standalone production server passed readiness, built assets, origin rejection, MCP, session and cart persistence across restart.",
  );
} finally {
  await stop(child);
  if (
    dir.startsWith(
      resolve(".local") +
        (process.platform === "win32" ? "\\" : "/") +
        "release-",
    )
  )
    await rm(dir, { recursive: true, force: true, maxRetries: 5 });
}
