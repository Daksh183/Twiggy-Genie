import { connect } from "../server/mcp.ts";
import assert from "node:assert/strict";
const origin = process.env.EVAL_BASE_URL || "http://127.0.0.1:3000";
const fresh = async () => {
  const res = await fetch(origin + "/api/eval/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      city: "Bengaluru",
      diet: "veg",
      allergens: ["peanut"],
      budget: 500,
    }),
  });
  assert.equal(res.status, 200);
  return connect(origin, (await res.json()).token);
};
const a = await fresh();
const b = await fresh();
try {
  const { tools } = await a.client.listTools();
  assert.deepEqual(
    tools.map((t) => t.name).sort(),
    [
      "search_restaurants",
      "get_menu",
      "add_to_cart",
      "view_cart",
      "preview_order",
      "place_order",
      "track_order",
      "cancel_order",
    ].sort(),
  );
  for (const tool of tools) {
    const result = tool.outputSchema?.properties?.result as {
      properties?: Record<string, unknown>;
    };
    const required: Record<string, string> = {
      search_restaurants: "restaurants",
      get_menu: "dishes",
      add_to_cart: "items",
      view_cart: "total",
      preview_order: "confirmation_id",
      place_order: "order_id",
      track_order: "status",
      cancel_order: "status",
    };
    assert.ok(
      result?.properties?.[required[tool.name]],
      "Missing structured output for " + tool.name,
    );
  }
  const results = await a.call("search_restaurants", { query: "dosa" });
  assert.ok(results.restaurants.length);
  const menu = await a.call("get_menu", { restaurant_id: "R001" });
  assert.ok(menu.dishes.some((d: any) => d.id === "D0001"));
  await assert.rejects(a.call("add_to_cart", { dish_id: "D0002" }));
  await a.call("add_to_cart", { dish_id: "D0001" });
  assert.equal((await b.call("view_cart")).total, 0);
  const quote = await a.call("preview_order");
  const args = { confirmation_id: quote.confirmation_id };
  await assert.rejects(b.call("place_order", args));
  const order = await a.call("place_order", args);
  assert.equal((await a.call("place_order", args)).order_id, order.order_id);
  const id = { order_id: order.order_id };
  await assert.rejects(b.call("track_order", id));
  assert.ok((await a.call("track_order", id)).status);
  assert.equal((await a.call("cancel_order", id)).status, "CANCELLED");
  console.log(
    "All 8 MCP tools passed, including isolation, retry and cancellation.",
  );
} finally {
  await a.close();
  await b.close();
}
