import { verifyToolSchemas } from "./tool-schemas.ts";
import assert from "node:assert/strict";
import { parseEvents } from "../contracts/events.ts";
import { connect } from "../server/mcp.ts";

const origin = new URL(process.env.EVAL_BASE_URL || "http://127.0.0.1:3000");
const local = ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname);
assert.ok(
  local || origin.protocol === "https:",
  "Use the public HTTPS address for hosted checks.",
);
assert.equal(origin.pathname, "/", "Use the web app origin without a path.");
assert.ok(
  !origin.search && !origin.hash && !origin.username && !origin.password,
  "Supply only the public origin.",
);
let token = "";
const request = async (
  path: string,
  method = "GET",
  body?: object,
  authenticated = false,
) => {
  const response = await fetch(new URL(path, origin), {
    method,
    redirect: "error",
    signal: AbortSignal.timeout(path === "/readyz" ? 115000 : 20000),
    headers: {
      ...(authenticated ? { Authorization: "Bearer " + token } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  assert.equal(response.status, 200, path + " returned " + response.status);
  return response;
};
try {
  const started = performance.now();
  const ready = await (await request("/readyz")).json();
  assert.equal(Number(ready.restaurants), 120);
  assert.equal(Number(ready.dishes), 3000);
  console.log(
    "Ready in " +
      Math.round(performance.now() - started) +
      " ms. 120 restaurants, 3,000 dishes.",
  );
  const home = await (await request("/")).text();
  const asset = home.match(/src="(\/assets\/[a-zA-Z0-9_\-.]+\.js)"/)?.[1];
  assert.ok(asset, "Production assets missing");
  assert.match(
    (await request(asset)).headers.get("content-type") ?? "",
    /javascript/,
  );
  const unauth = await fetch(new URL("/mcp", origin), {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  assert.equal(unauth.status, 401);
  const session = await (
    await request("/api/eval/token", "POST", {
      city: "Bengaluru",
      diet: "veg",
      allergens: ["peanut"],
      budget: 400,
    })
  ).json();
  assert.ok(
    typeof session.token === "string" && session.token.length > 12,
    "No judge token",
  );
  token = session.token;
  const { call, client, close } = await connect(origin.origin, token);
  try {
    const tools = (await client.listTools()).tools;
    verifyToolSchemas(tools);
    const menu = await call("get_menu", { restaurant_id: "R001" });
    assert.ok(menu.dishes.some((d: any) => d.id === "D0001"));
    const search = await call("search_restaurants", {
      query: "dosa",
      max_price: 400,
    });
    const entries = search.restaurants.flatMap((r: any) => r.dishes);
    assert.ok(entries.length > 0);
    assert.ok(
      entries.every(
        (d: any) =>
          d.veg_type === "veg" &&
          !d.allergens.includes("peanut") &&
          d.price <= 400,
      ),
    );
    console.log(
      "Authenticated MCP client found all 8 tools. Menu and filters passed.",
    );
  } finally {
    await close();
  }
  const events = await request(
    "/api/chat",
    "POST",
    { text: "Find a vegetarian dosa under 400, no peanuts" },
    true,
  );
  assert.match(events.headers.get("content-type") ?? "", /event-stream/);
  let result: any;
  let search = false;
  for await (const event of parseEvents(events)) {
    if (event.error) throw Error("Chat reported a tool error");
    if (event.tool === "search_restaurants") search = true;
    if (event.result) result = event.result;
  }
  assert.ok(search && result?.options?.length, "No suggestions through chat");
  assert.ok(
    result.options.every(
      (x: any) =>
        x.veg_type === "veg" &&
        x.price < 400 &&
        !x.allergens.includes("peanut"),
    ),
  );
  const state = await (
    await request("/api/profile", "GET", undefined, true)
  ).json();
  assert.equal(state.cart.total, 0);
  assert.equal(state.orders.length, 0);
  console.log(
    "Verified chat search with " +
      result.options.length +
      " eligible choices. Parser: " +
      result.parser +
      ". Cart and orders stayed empty.",
  );
  if (process.env.REQUIRE_GEMINI === "true")
    assert.equal(
      result.parser,
      "gemini",
      "Gemini unavailable. Check Free tier, quota and server environment.",
    );
  console.log("App", origin.origin, "MCP", new URL("/mcp", origin).href);
} finally {
  if (token) await request("/api/logout", "POST", {}, true);
}
