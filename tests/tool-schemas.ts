import assert from "node:assert/strict";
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
export function verifyToolSchemas(
  tools: Array<{
    name: string;
    outputSchema?: { properties?: Record<string, unknown> };
  }>,
) {
  assert.deepEqual(
    tools.map((t) => t.name).sort(),
    Object.keys(required).sort(),
  );
  for (const tool of tools) {
    const result = tool.outputSchema?.properties?.result as {
      properties?: Record<string, unknown>;
    };
    assert.ok(
      result?.properties?.[required[tool.name]],
      "Missing structured output for " + tool.name,
    );
  }
}
